// Package category — service.go hosts the business logic + the idempotent
// seed routine that inserts predefined categories on startup.
package category

import (
        "context"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// Service is the category-domain business-logic layer.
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

// Seed inserts every predefined category that doesn't yet exist. Idempotent
// — existing categories (matched by slug) are left untouched so manual
// edits / additions by the operator are preserved. Called from app.New at
// boot time after AutoMigrate.
func (s *Service) Seed(ctx context.Context) error {
        for _, p := range PredefinedCategories {
                slug := Slugify(p.Name)
                // Try to find by slug; if not found, insert.
                if _, err := s.repo.FindBySlug(ctx, slug); err == nil {
                        continue // already exists — skip
                }
                c := &Category{
                        Name:        p.Name,
                        Slug:        slug,
                        Description: p.Description,
                        Color:       p.Color,
                        Icon:        p.Icon,
                        SortOrder:   p.SortOrder,
                        IsActive:    true,
                }
                if err := s.repo.Create(ctx, c); err != nil {
                        s.logger.Warn("category seed: failed to insert",
                                zap.String("name", p.Name), zap.Error(err))
                        // Continue seeding the rest rather than aborting.
                }
        }
        return nil
}

// List returns every category (or only active ones when activeOnly=true).
// Used by the frontend to populate the category picker.
func (s *Service) List(ctx context.Context, activeOnly bool) ([]dto.CategorySummary, error) {
        cats, err := s.repo.List(ctx, activeOnly)
        if err != nil {
                return nil, err
        }
        out := make([]dto.CategorySummary, 0, len(cats))
        for i := range cats {
                out = append(out, cats[i].ToSummary())
        }
        return out, nil
}

// GetBySlug loads a single category by its slug.
func (s *Service) GetBySlug(ctx context.Context, slug string) (dto.CategoryResponse, error) {
        c, err := s.repo.FindBySlug(ctx, slug)
        if err != nil {
                return dto.CategoryResponse{}, err
        }
        return c.ToResponse(), nil
}

// ResolveBySlugs resolves a slice of slugs to category models. Returns
// ErrBadRequest when any slug doesn't match a predefined category (categories
// are NOT user-creatable — they must exist).
func (s *Service) ResolveBySlugs(ctx context.Context, slugs []string) ([]*Category, error) {
        if len(slugs) == 0 {
                return nil, nil
        }
        // Deduplicate slugs while preserving order.
        seen := make(map[string]struct{}, len(slugs))
        unique := make([]string, 0, len(slugs))
        for _, sl := range slugs {
                if sl == "" {
                        continue
                }
                if _, ok := seen[sl]; ok {
                        continue
                }
                seen[sl] = struct{}{}
                unique = append(unique, sl)
        }
        out := make([]*Category, 0, len(unique))
        for _, sl := range unique {
                c, err := s.repo.FindBySlug(ctx, sl)
                if err != nil {
                        return nil, utils.Wrap(err, 400, "unknown category slug: "+sl)
                }
                out = append(out, c)
        }
        return out, nil
}

// IncrementUseCount is called by the book service when a book's categories
// change. delta is +1 per newly-associated category, -1 per removed one.
func (s *Service) IncrementUseCount(ctx context.Context, id string, delta int) error {
        return s.repo.IncrementUseCount(ctx, id, delta)
}
