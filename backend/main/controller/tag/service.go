// Package tag — service.go hosts the business logic. The key operation is
// ResolveByNames which upserts tags by name: when a user submits a tag name
// that already exists (case-insensitive slug match), the existing tag is
// reused rather than creating a duplicate. This keeps the tag namespace
// clean and lets click_count / use_count aggregate across all books sharing
// the tag.
package tag

import (
        "context"
        "strings"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
)

// Service is the tag-domain business-logic layer.
type Service struct {
        repo   Repository
        logger *zap.Logger
}

// NewService wires the service. log may be nil (defaults to logger.L).
func NewService(repo Repository, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, logger: log}
}

// List returns tags ordered by sort ("click_count" | "use_count" | "name").
// limit caps the result (0 = no limit). Used by the frontend to render the
// tag cloud / popular tags.
func (s *Service) List(ctx context.Context, sort string, limit int) ([]dto.TagSummary, error) {
        tags, err := s.repo.List(ctx, sort, limit)
        if err != nil {
                return nil, err
        }
        out := make([]dto.TagSummary, 0, len(tags))
        for i := range tags {
                out = append(out, tags[i].ToSummary())
        }
        return out, nil
}

// GetBySlug loads a single tag by its slug.
func (s *Service) GetBySlug(ctx context.Context, slug string) (dto.TagResponse, error) {
        t, err := s.repo.FindBySlug(ctx, slug)
        if err != nil {
                return dto.TagResponse{}, err
        }
        return t.ToResponse(), nil
}

// RecordClick increments the tag's click_count by 1. Raw count — every click
// is recorded regardless of which user clicked. Idempotent on the caller
// side (frontend calls once per click).
func (s *Service) RecordClick(ctx context.Context, slug string) error {
        t, err := s.repo.FindBySlug(ctx, slug)
        if err != nil {
                return err
        }
        return s.repo.IncrementClickCount(ctx, t.ID)
}

// ResolveByNames resolves a slice of tag names to Tag models, upserting any
// that don't yet exist. Duplicate names in the input are collapsed. Names
// are trimmed; empty names are dropped. The returned slice preserves the
// order of the input (deduplicated).
//
// This is the dedup-friendly upsert: if "magic" already exists, submitting
// "magic" again reuses the existing tag (no duplicate row, click_count +
// use_count aggregate correctly).
func (s *Service) ResolveByNames(ctx context.Context, names []string) ([]*Tag, error) {
        if len(names) == 0 {
                return nil, nil
        }
        // Deduplicate by slug while preserving order.
        seen := make(map[string]struct{}, len(names))
        unique := make([]string, 0, len(names))
        for _, n := range names {
                n = strings.TrimSpace(n)
                if n == "" {
                        continue
                }
                slug := Slugify(n)
                if _, ok := seen[slug]; ok {
                        continue
                }
                seen[slug] = struct{}{}
                unique = append(unique, n)
        }
        out := make([]*Tag, 0, len(unique))
        for _, n := range unique {
                t, err := s.repo.FindBySlug(ctx, Slugify(n))
                if err == nil {
                        // Existing tag — reuse.
                        out = append(out, t)
                        continue
                }
                // Not found — create. Race-safe: a concurrent create with the same
                // slug would fail on the unique index; we treat that as "already
                // exists" and re-fetch.
                t = &Tag{Name: n, Slug: Slugify(n)}
                if err := s.repo.Create(ctx, t); err != nil {
                        // Likely a unique-constraint race — re-fetch.
                        t2, ferr := s.repo.FindBySlug(ctx, Slugify(n))
                        if ferr != nil {
                                return nil, err
                        }
                        t = t2
                }
                out = append(out, t)
        }
        return out, nil
}

// IncrementUseCount is called by the book service when a book's tags change.
func (s *Service) IncrementUseCount(ctx context.Context, id string, delta int) error {
        return s.repo.IncrementUseCount(ctx, id, delta)
}

// Search returns tags whose name matches query (case-insensitive), ordered by
// use_count DESC. limit caps the result (0 = no limit).
func (s *Service) Search(ctx context.Context, query string, limit int) ([]dto.TagSummary, error) {
        tags, err := s.repo.Search(ctx, query, limit)
        if err != nil {
                return nil, err
        }
        out := make([]dto.TagSummary, 0, len(tags))
        for i := range tags {
                out = append(out, tags[i].ToSummary())
        }
        return out, nil
}
