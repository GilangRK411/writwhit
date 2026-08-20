// Package session — persistence.go adds optional file-based snapshotting to
// the in-memory Store so sessions and the refresh-token allowlist survive
// process restarts.
//
// When SetSnapshotPath is called with a non-empty path, the store:
//   - loads the snapshot file on the next LoadSnapshot call (typically at boot);
//   - writes a fresh snapshot on a background ticker via StartSnapshotter;
//   - writes a final snapshot on Shutdown.
//
// The snapshot format is a plain JSON document containing the sessions map,
// the userIndex reverse map, and the refreshTokens allowlist. Per-session
// expiry timers are re-armed on load; sessions that are already expired at
// load time are discarded.
//
// This is NOT a substitute for a shared store (Redis, etc.) in a multi-node
// deployment — it only helps the single-node case where restarts would
// otherwise invalidate every active session.
package session

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// snapshotRecord is the on-disk JSON representation. It is intentionally
// versioned so future schema changes can be detected and migrated.
type snapshotRecord struct {
	Version       int                  `json:"version"`
	SavedAt       time.Time            `json:"saved_at"`
	Sessions      []sessionSnapshot    `json:"sessions"`
	RefreshTokens map[string]string    `json:"refresh_tokens"`
	// SessionTokens maps sessionID → set of refresh tokens issued for that
	// session, so single-session logout can revoke the refresh tokens too.
	SessionTokens map[string][]string `json:"session_tokens"`
}

// sessionSnapshot is the serialisable form of one session entry.
type sessionSnapshot struct {
	Data       SessionData `json:"data"`
	Generation int64       `json:"generation"`
}

// SetSnapshotPath enables file-based persistence. After calling this, callers
// should invoke LoadSnapshot to restore state, then StartSnapshotter to begin
// periodic saves. Pass an empty path to disable.
func (s *Store) SetSnapshotPath(path string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.snapshotPath = path
}

// LoadSnapshot reads the snapshot file (if it exists) and restores every
// non-expired session + refresh token into the in-memory maps. Per-session
// expiry timers are re-armed. A missing file is not an error — the store
// simply starts empty.
func (s *Store) LoadSnapshot() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.snapshotPath == "" {
		return nil
	}

	data, err := os.ReadFile(s.snapshotPath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil // fresh start — no snapshot to load
		}
		return fmt.Errorf("session: read snapshot %s: %w", s.snapshotPath, err)
	}

	var rec snapshotRecord
	if err := json.Unmarshal(data, &rec); err != nil {
		return fmt.Errorf("session: parse snapshot: %w", err)
	}
	if rec.Version != 1 {
		return fmt.Errorf("session: unsupported snapshot version %d", rec.Version)
	}

	now := time.Now().UTC()
	restored := 0
	for _, ss := range rec.Sessions {
		// Discard already-expired sessions.
		if !ss.Data.ExpiresAt.IsZero() && now.After(ss.Data.ExpiresAt) {
			continue
		}
		e := &entry{data: ss.Data, generation: ss.Generation}
		s.sessions[ss.Data.ID] = e
		s.addToUserIndexLocked(ss.Data.UserID, ss.Data.ID)
		s.scheduleExpiryLocked(ss.Data.ID, e)
		restored++
	}
	// Restore the refresh-token allowlist.
	for tok, uid := range rec.RefreshTokens {
		s.refreshTokens[tok] = uid
	}
	// Restore the session→tokens reverse index.
	for sid, toks := range rec.SessionTokens {
		set := make(map[string]struct{}, len(toks))
		for _, t := range toks {
			set[t] = struct{}{}
		}
		s.sessionTokens[sid] = set
	}
	return nil
}

// SaveSnapshot writes the current state to the snapshot file atomically
// (write to a temp file then rename). Expired sessions are filtered out
// so the file does not grow unboundedly.
func (s *Store) SaveSnapshot() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.snapshotPath == "" {
		return nil
	}

	now := time.Now().UTC()
	rec := snapshotRecord{
		Version:       1,
		SavedAt:       now,
		RefreshTokens: make(map[string]string, len(s.refreshTokens)),
		SessionTokens: make(map[string][]string, len(s.sessionTokens)),
	}

	// Copy refresh tokens.
	for tok, uid := range s.refreshTokens {
		rec.RefreshTokens[tok] = uid
	}
	// Copy session→tokens index.
	for sid, set := range s.sessionTokens {
		toks := make([]string, 0, len(set))
		for t := range set {
			toks = append(toks, t)
		}
		rec.SessionTokens[sid] = toks
	}
	// Copy non-expired sessions.
	for id, e := range s.sessions {
		if !e.data.ExpiresAt.IsZero() && now.After(e.data.ExpiresAt) {
			continue
		}
		rec.Sessions = append(rec.Sessions, sessionSnapshot{
			Data:       e.data,
			Generation: e.generation,
		})
		_ = id
	}

	data, err := json.MarshalIndent(rec, "", "  ")
	if err != nil {
		return fmt.Errorf("session: marshal snapshot: %w", err)
	}

	// Atomic write: temp file + rename.
	dir := filepath.Dir(s.snapshotPath)
	tmp, err := os.CreateTemp(dir, ".session-snap-*.tmp")
	if err != nil {
		return fmt.Errorf("session: create temp snapshot: %w", err)
	}
	tmpName := tmp.Name()
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		os.Remove(tmpName)
		return fmt.Errorf("session: write temp snapshot: %w", err)
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmpName)
		return fmt.Errorf("session: close temp snapshot: %w", err)
	}
	if err := os.Rename(tmpName, s.snapshotPath); err != nil {
		os.Remove(tmpName)
		return fmt.Errorf("session: rename snapshot: %w", err)
	}
	return nil
}

// StartSnapshotter launches a background goroutine that calls SaveSnapshot
// on the given interval. The goroutine exits when ctx is cancelled and writes
// a final snapshot before returning.
func (s *Store) StartSnapshotter(ctx context.Context, interval time.Duration) {
	if s.snapshotPath == "" || interval <= 0 {
		return
	}
	var once sync.Once
	go func() {
		t := time.NewTicker(interval)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				// Final save on shutdown.
				once.Do(func() { _ = s.SaveSnapshot() })
				return
			case <-t.C:
				_ = s.SaveSnapshot()
			}
		}
	}()
}
