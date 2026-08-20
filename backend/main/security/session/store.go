// Package session hosts the in-memory session store. Sessions are the
// server-side counterpart to the browser's refresh-token cookie: each login
// creates a SessionData record containing user id, IP, user agent and an
// optional browser fingerprint hash. Records expire after a configurable TTL
// (per-session time.AfterFunc timer, with a background sweeper goroutine as
// a backstop for leaked timers).
//
// The Store also implements token.RefreshStore: refresh tokens issued by
// token.RefreshTokenManager are recorded in an allowlist (refreshTokens).
// We use an allowlist (rather than a denylist) so that re-use of a rotated
// refresh token is automatically detectable: the entry was already removed
// when the token was rotated. session.Store therefore satisfies
// token.RefreshStore structurally — no wrapper required.
package session

import (
        "context"
        "sync"
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/utils"
)

// SessionData captures the server-side state for a single session.
type SessionData struct {
        ID           string
        UserID       string
        Username     string
        IP           string
        UserAgent    string
        Fingerprint  string
        CreatedAt    time.Time
        LastAccessed time.Time
        ExpiresAt    time.Time
        Metadata     map[string]string
}

// entry is the internal storage record. The timer auto-deletes the session on
// expiry; keeping a reference lets us Stop it on manual Delete. generation is
// bumped every time the entry is re-armed (Update); the AfterFunc closure
// captures the generation and skips deletion if it doesn't match, so a stale
// timer firing after a re-arm doesn't nuke a still-valid session.
type entry struct {
        data       SessionData
        timer      *time.Timer
        generation int64
}

// Store is a concurrency-safe in-memory session store with TTL.
//
// Sessions are kept in a plain map guarded by an RWMutex (rather than sync.Map)
// because we need atomic coordination across the sessions map, the per-user
// index, the refresh-token allowlist, and the session→token reverse index
// during multi-key operations such as DeleteAllForUser. The mutex is held
// briefly even on read, which is fine for the in-process, single-node
// deployment the writwhit backend targets.
//
// When snapshotPath is set (via SetSnapshotPath), the store can persist its
// state to disk so sessions survive process restarts. See persistence.go.
type Store struct {
        mu            sync.RWMutex
        sessions      map[string]*entry              // session ID -> entry
        userIndex     map[string]map[string]struct{}  // userID -> set of session IDs
        refreshTokens map[string]string              // refresh token -> userID (allowlist)
        sessionTokens map[string]map[string]struct{} // session ID -> set of refresh tokens (reverse index)
        defaultTTL    time.Duration
        snapshotPath  string // when non-empty, enables file-based persistence
}

// NewStore builds a new in-memory store. Sessions expire after defaultTTL.
func NewStore(defaultTTL time.Duration) *Store {
        return &Store{
                sessions:      make(map[string]*entry),
                userIndex:     make(map[string]map[string]struct{}),
                refreshTokens: make(map[string]string),
                sessionTokens: make(map[string]map[string]struct{}),
                defaultTTL:    defaultTTL,
        }
}

// Create inserts a new session and returns the fully-populated SessionData
// (with the generated ID + timestamps filled in). If data.ID is empty a UUID
// is generated. ExpiresAt is set to now+defaultTTL if zero. Conflict on an
// existing ID returns *utils.ErrConflict.
//
// Returning the populated record (rather than re-fetching via Get) avoids a
// race where the session could be evicted between Create and Get, and avoids
// the pass-by-value bug where the caller's local SessionData.ID never gets
// the generated UUID.
func (s *Store) Create(ctx context.Context, data SessionData) (*SessionData, error) {
        if data.ID == "" {
                data.ID = uuid.NewString()
        }
        now := time.Now().UTC()
        if data.CreatedAt.IsZero() {
                data.CreatedAt = now
        }
        if data.LastAccessed.IsZero() {
                data.LastAccessed = now
        }
        if data.ExpiresAt.IsZero() {
                data.ExpiresAt = now.Add(s.defaultTTL)
        }
        s.mu.Lock()
        defer s.mu.Unlock()
        if _, ok := s.sessions[data.ID]; ok {
                return nil, utils.ErrConflict
        }
        e := &entry{data: data}
        s.scheduleExpiryLocked(data.ID, e)
        s.sessions[data.ID] = e
        s.addToUserIndexLocked(data.UserID, data.ID)
        out := data // return a copy so callers can't mutate the stored entry
        return &out, nil
}

// Get returns the session with the given id, or *utils.ErrUnauthorized if it
// doesn't exist or has expired. LastAccessed is updated on successful Get.
func (s *Store) Get(ctx context.Context, id string) (*SessionData, error) {
        s.mu.Lock()
        defer s.mu.Unlock()
        e, ok := s.sessions[id]
        if !ok {
                return nil, utils.ErrUnauthorized
        }
        now := time.Now().UTC()
        if !e.data.ExpiresAt.IsZero() && now.After(e.data.ExpiresAt) {
                s.deleteLocked(id)
                return nil, utils.ErrUnauthorized
        }
        e.data.LastAccessed = now
        out := e.data
        return &out, nil
}

// Update applies fn to the session's data in-place. fn must not block.
func (s *Store) Update(ctx context.Context, id string, fn func(*SessionData)) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        e, ok := s.sessions[id]
        if !ok {
                return utils.ErrNotFound
        }
        fn(&e.data)
        // Re-arm the expiry timer in case fn changed ExpiresAt.
        if e.timer != nil {
                e.timer.Stop()
        }
        s.scheduleExpiryLocked(id, e)
        return nil
}

// Delete removes the session with the given id. Idempotent.
func (s *Store) Delete(ctx context.Context, id string) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        s.deleteLocked(id)
        return nil
}

// DeleteAllForUser removes every session belonging to userID.
func (s *Store) DeleteAllForUser(ctx context.Context, userID string) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        ids := s.userIndex[userID]
        for id := range ids {
                s.deleteLocked(id)
        }
        return nil
}

// Count returns the current number of live sessions.
func (s *Store) Count(ctx context.Context) int {
        s.mu.RLock()
        defer s.mu.RUnlock()
        return len(s.sessions)
}

// CountForUser returns the number of live sessions belonging to userID.
func (s *Store) CountForUser(userID string) int {
        s.mu.RLock()
        defer s.mu.RUnlock()
        return len(s.userIndex[userID])
}

// EvictOldestForUser removes the oldest (by CreatedAt) session for userID and
// returns its ID. Returns "" when the user has no sessions. Used by the
// Manager to enforce MaxSessionsPerUser — when a new login would exceed the
// cap, the oldest session is evicted first.
func (s *Store) EvictOldestForUser(userID string) string {
        s.mu.Lock()
        defer s.mu.Unlock()
        ids := s.userIndex[userID]
        if len(ids) == 0 {
                return ""
        }
        var oldestID string
        var oldestTime time.Time
        for id := range ids {
                e, ok := s.sessions[id]
                if !ok {
                        continue
                }
                if oldestID == "" || e.data.CreatedAt.Before(oldestTime) {
                        oldestID = id
                        oldestTime = e.data.CreatedAt
                }
        }
        if oldestID != "" {
                s.deleteLocked(oldestID)
                // Also revoke refresh tokens bound to the evicted session.
                if set, ok := s.sessionTokens[oldestID]; ok {
                        for tok := range set {
                                delete(s.refreshTokens, tok)
                        }
                        delete(s.sessionTokens, oldestID)
                }
        }
        return oldestID
}

// StartSweeper launches a background goroutine that periodically evicts
// expired sessions. This is a backstop for the per-session time.AfterFunc
// timer (in case timers are stopped/leaked). Cancel via ctx.
func (s *Store) StartSweeper(ctx context.Context, interval time.Duration) {
        go func() {
                t := time.NewTicker(interval)
                defer t.Stop()
                for {
                        select {
                        case <-ctx.Done():
                                return
                        case <-t.C:
                                s.sweepExpired()
                        }
                }
        }()
}

// --- token.RefreshStore implementation ---
//
// NOTE: The Store method here accepts an additional sessionID parameter so the
// store can maintain a sessionID → refresh-tokens reverse index. This satisfies
// an extended RefreshStore interface (see token.RefreshStoreWithSession). The
// legacy 3-arg Store is kept as a thin wrapper for backward compatibility.

// Store records a refresh token in the allowlist bound to userID + sessionID.
// The sessionID is used to maintain a reverse index so single-session logout
// can revoke all refresh tokens issued for that session.
func (s *Store) Store(ctx context.Context, token, userID, sessionID string) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        s.refreshTokens[token] = userID
        if sessionID != "" {
                set, ok := s.sessionTokens[sessionID]
                if !ok {
                        set = make(map[string]struct{})
                        s.sessionTokens[sessionID] = set
                }
                set[token] = struct{}{}
        }
        return nil
}

// StoreLegacy records a refresh token without a session binding. Kept for
// backward compatibility with code paths that don't have a sessionID.
func (s *Store) StoreLegacy(ctx context.Context, token, userID string) error {
        return s.Store(ctx, token, userID, "")
}

// Validate returns nil iff token is in the allowlist and bound to userID.
// (Satisfies token.RefreshStore.)
func (s *Store) Validate(ctx context.Context, token, userID string) error {
        s.mu.RLock()
        defer s.mu.RUnlock()
        got, ok := s.refreshTokens[token]
        if !ok || got != userID {
                return utils.ErrUnauthorized
        }
        return nil
}

// Revoke removes token from the allowlist and its session reverse-index entry.
// Idempotent.
// (Satisfies token.RefreshStore.)
func (s *Store) Revoke(ctx context.Context, token string) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        delete(s.refreshTokens, token)
        // Remove the token from every session set (we don't know which session it
        // belonged to without a reverse lookup; a linear scan is acceptable since
        // the typical user has very few sessions).
        for sid, set := range s.sessionTokens {
                if _, ok := set[token]; ok {
                        delete(set, token)
                        if len(set) == 0 {
                                delete(s.sessionTokens, sid)
                        }
                }
        }
        return nil
}

// RevokeAllForUser removes every refresh token bound to userID.
// (Satisfies token.RefreshStore.)
func (s *Store) RevokeAllForUser(ctx context.Context, userID string) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        for tok, uid := range s.refreshTokens {
                if uid == userID {
                        delete(s.refreshTokens, tok)
                }
        }
        // Also clear the session→tokens reverse index for this user's sessions.
        for sid := range s.userIndex[userID] {
                delete(s.sessionTokens, sid)
        }
        return nil
}

// RevokeAllForSession removes every refresh token issued for the given session
// ID. Used by single-session logout to ensure the refresh token is invalidated
// alongside the session (closing the gap where a stolen refresh token could
// still be rotated after the session was destroyed).
func (s *Store) RevokeAllForSession(ctx context.Context, sessionID string) error {
        s.mu.Lock()
        defer s.mu.Unlock()
        set, ok := s.sessionTokens[sessionID]
        if !ok {
                return nil
        }
        for tok := range set {
                delete(s.refreshTokens, tok)
        }
        delete(s.sessionTokens, sessionID)
        return nil
}

// --- internal helpers ---

// scheduleExpiryLocked arms a time.AfterFunc to delete the session on
// expiry. Caller must hold s.mu.
func (s *Store) scheduleExpiryLocked(id string, e *entry) {
        if e.data.ExpiresAt.IsZero() {
                return
        }
        dur := time.Until(e.data.ExpiresAt)
        if dur <= 0 {
                // Already expired: defer a micro-second deletion so the caller's
                // Create / Update returns successfully.
                dur = time.Microsecond
        }
        e.generation++
        gen := e.generation
        e.timer = time.AfterFunc(dur, func() {
                s.mu.Lock()
                defer s.mu.Unlock()
                cur, ok := s.sessions[id]
                if !ok || cur.generation != gen {
                        // Session was deleted or re-armed after this timer was scheduled.
                        return
                }
                s.deleteLocked(id)
        })
}

// deleteLocked removes the session, its user-index entry, and any refresh
// tokens bound to it via the sessionTokens reverse index. Caller must hold
// s.mu. Stops the timer if armed.
func (s *Store) deleteLocked(id string) {
        e, ok := s.sessions[id]
        if !ok {
                return
        }
        if e.timer != nil {
                e.timer.Stop()
        }
        delete(s.sessions, id)
        s.removeFromUserIndexLocked(e.data.UserID, id)
        // Revoke refresh tokens bound to this session.
        if set, ok := s.sessionTokens[id]; ok {
                for tok := range set {
                        delete(s.refreshTokens, tok)
                }
                delete(s.sessionTokens, id)
        }
}

// addToUserIndexLocked records that session id belongs to userID.
func (s *Store) addToUserIndexLocked(userID, id string) {
        if userID == "" {
                return
        }
        set, ok := s.userIndex[userID]
        if !ok {
                set = make(map[string]struct{})
                s.userIndex[userID] = set
        }
        set[id] = struct{}{}
}

// removeFromUserIndexLocked removes id from userID's set.
func (s *Store) removeFromUserIndexLocked(userID, id string) {
        set, ok := s.userIndex[userID]
        if !ok {
                return
        }
        delete(set, id)
        if len(set) == 0 {
                delete(s.userIndex, userID)
        }
}

// sweepExpired iterates sessions and deletes expired ones.
func (s *Store) sweepExpired() {
        now := time.Now().UTC()
        s.mu.Lock()
        defer s.mu.Unlock()
        for id, e := range s.sessions {
                if !e.data.ExpiresAt.IsZero() && now.After(e.data.ExpiresAt) {
                        s.deleteLocked(id)
                }
        }
}