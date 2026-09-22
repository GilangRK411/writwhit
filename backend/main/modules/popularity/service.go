// Package popularity — service.go is the read-side service consumed by the
// HTTP handler. It reads from the snapshot table (for popular/trending) and
// the books table (for new) — NO real-time computation, so the endpoints are
// O(limit) index scans regardless of platform size.
//
// ListPopular   → /books/popular?window=7d|30d|all  (reads snapshots)
// ListTrending  → /books/trending                   (alias for popular?window=7d)
// ListNew       → /books/new                        (reads books ORDER BY created_at DESC)
package popularity

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"gorm.io/gorm"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// BookSummary is the lightweight wire representation returned by the popularity
// endpoints. The full book payload (description, tags, etc.) is intentionally
// omitted — the /books/popular list is a discovery surface, not a detail page.
// Callers that need the full payload follow up with GET /books/:id.
type BookSummary struct {
	ID             string    `json:"id"`
	Title          string    `json:"title"`
	CoverURL       string    `json:"cover_url"`
	AuthorID       string    `json:"author_id"`
	AuthorName     string    `json:"author_name"`
	AuthorUsername string    `json:"author_username"`
	IsCompleted    bool      `json:"is_completed"`
	AdultMode      bool      `json:"adult_mode"`
	Score          float64   `json:"score,omitempty"`
	Window         string    `json:"window,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
}

// Service is the read-side popularity service. Construct once via NewService
// and inject into the handler.
type Service struct {
	db     *gorm.DB
	repo   Repository
	logger *zap.Logger
}

// NewService builds a Service. db may be nil (falls back to database.GetDB()).
func NewService(db *gorm.DB, repo Repository, log *zap.Logger) *Service {
	if db == nil {
		db = database.GetDB()
	}
	if log == nil {
		log = logger.L
	}
	return &Service{db: db, repo: repo, logger: log}
}

// ListPopular returns books ordered by popularity score for the given window.
// Reads from book_popularity_snapshots (pre-computed by the scorer) + joins
// with books for the wire fields.
func (s *Service) ListPopular(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if s == nil || s.repo == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "popularity service not configured")
	}
	if window == "" {
		window = Window7d
	}
	if !isValidWindow(window) {
		return nil, utils.New(http.StatusBadRequest, fmt.Sprintf("invalid window %q (use 1d, 7d, 30d, or all)", window))
	}
	if limit <= 0 || limit > 200 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}

	// 1. Fetch snapshots ordered by score DESC.
	snapshots, err := s.repo.ListByWindow(ctx, window, WeightVersion, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("list snapshots: %w", err)
	}
	if len(snapshots) == 0 {
		return []BookSummary{}, nil
	}

	// 2. Collect book IDs for the IN clause.
	bookIDs := make([]string, len(snapshots))
	scoreByID := make(map[string]float64, len(snapshots))
	for i, snap := range snapshots {
		bookIDs[i] = snap.BookID
		scoreByID[snap.BookID] = snap.Score
	}

	// 3. Fetch book rows for the wire fields.
	var books []struct {
		ID          string `gorm:"column:id"`
		Title       string `gorm:"column:title"`
		CoverURL    string `gorm:"column:cover_url"`
		AuthorID    string `gorm:"column:user_id"`
		IsCompleted bool   `gorm:"column:is_completed"`
		AdultMode   bool   `gorm:"column:adult_mode"`
	}
	if err := s.db.WithContext(ctx).
		Table("books").
		Select("id, title, cover_url, user_id, is_completed, adult_mode").
		Where("id IN ?", bookIDs).
		Where("deleted_at IS NULL").
		Find(&books).Error; err != nil {
		return nil, fmt.Errorf("fetch books: %w", err)
	}

	// 4. Fetch author names (single batched query via the users table).
	authorIDs := make([]string, 0, len(books))
	for _, b := range books {
		authorIDs = append(authorIDs, b.AuthorID)
	}
	authorNames := make(map[string]struct {
		DisplayName string
		Username    string
	})
	if len(authorIDs) > 0 {
		var users []struct {
			ID          string `gorm:"column:id"`
			DisplayName string `gorm:"column:display_name"`
			Username    string `gorm:"column:username"`
		}
		if err := s.db.WithContext(ctx).
			Table("users").
			Select("id, display_name, username").
			Where("id IN ?", authorIDs).
			Find(&users).Error; err != nil {
			s.logger.Warn("popularity: fetch authors failed", zap.Error(err))
		} else {
			for _, u := range users {
				authorNames[u.ID] = struct {
					DisplayName string
					Username    string
				}{u.DisplayName, u.Username}
			}
		}
	}

	// 5. Build response, preserving the snapshot's score ordering.
	bookByID := make(map[string]struct {
		Title, CoverURL, AuthorID string
		IsCompleted, AdultMode    bool
	}, len(books))
	for _, b := range books {
		bookByID[b.ID] = struct {
			Title, CoverURL, AuthorID string
			IsCompleted, AdultMode    bool
		}{b.Title, b.CoverURL, b.AuthorID, b.IsCompleted, b.AdultMode}
	}

	out := make([]BookSummary, 0, len(snapshots))
	for _, snap := range snapshots {
		b, ok := bookByID[snap.BookID]
		if !ok {
			continue
		}
		author := authorNames[b.AuthorID]
		out = append(out, BookSummary{
			ID:             snap.BookID,
			Title:          b.Title,
			CoverURL:       b.CoverURL,
			AuthorID:       b.AuthorID,
			AuthorName:     author.DisplayName,
			AuthorUsername: author.Username,
			IsCompleted:    b.IsCompleted,
			AdultMode:      b.AdultMode,
			Score:          snap.Score,
			Window:         window,
		})
	}
	return out, nil
}

// ListTrending is a convenience alias for ListPopular with window="7d".
func (s *Service) ListTrending(ctx context.Context, limit, offset int) ([]BookSummary, error) {
	return s.ListPopular(ctx, Window7d, limit, offset)
}

// ListNew returns books ordered by created_at DESC. Does NOT use the snapshot
// table — this is a simple query against the books table. Exposed as a
// separate endpoint so the frontend's "New" tab has a stable URL.
func (s *Service) ListNew(ctx context.Context, limit, offset int) ([]BookSummary, error) {
	if s == nil || s.db == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "popularity service not configured")
	}
	if limit <= 0 || limit > 200 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}

	var books []struct {
		ID          string    `gorm:"column:id"`
		Title       string    `gorm:"column:title"`
		CoverURL    string    `gorm:"column:cover_url"`
		AuthorID    string    `gorm:"column:user_id"`
		IsCompleted bool      `gorm:"column:is_completed"`
		AdultMode   bool      `gorm:"column:adult_mode"`
		CreatedAt   time.Time `gorm:"column:created_at"`
	}
	if err := s.db.WithContext(ctx).
		Table("books").
		Select("id, title, cover_url, user_id, is_completed, adult_mode, created_at").
		Where("is_public = ? AND deleted_at IS NULL", true).
		Order("created_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&books).Error; err != nil {
		return nil, fmt.Errorf("list new books: %w", err)
	}

	if len(books) == 0 {
		return []BookSummary{}, nil
	}

	authorIDs := make([]string, 0, len(books))
	for _, b := range books {
		authorIDs = append(authorIDs, b.AuthorID)
	}
	authorNames := make(map[string]struct {
		DisplayName string
		Username    string
	})
	var users []struct {
		ID          string `gorm:"column:id"`
		DisplayName string `gorm:"column:display_name"`
		Username    string `gorm:"column:username"`
	}
	if err := s.db.WithContext(ctx).
		Table("users").
		Select("id, display_name, username").
		Where("id IN ?", authorIDs).
		Find(&users).Error; err != nil {
		s.logger.Warn("popularity: fetch authors (new) failed", zap.Error(err))
	} else {
		for _, u := range users {
			authorNames[u.ID] = struct {
				DisplayName string
				Username    string
			}{u.DisplayName, u.Username}
		}
	}

	out := make([]BookSummary, 0, len(books))
	for _, b := range books {
		author := authorNames[b.AuthorID]
		out = append(out, BookSummary{
			ID:             b.ID,
			Title:          b.Title,
			CoverURL:       b.CoverURL,
			AuthorID:       b.AuthorID,
			AuthorName:     author.DisplayName,
			AuthorUsername: author.Username,
			IsCompleted:    b.IsCompleted,
			AdultMode:      b.AdultMode,
			CreatedAt:      b.CreatedAt,
		})
	}
	return out, nil
}

// GetSnapshot returns the popularity snapshot for a single book + window.
// Used by the book detail page's "popularity badge" UI. Returns
// utils.ErrNotFound when no snapshot exists (book has no engagement yet).
func (s *Service) GetSnapshot(ctx context.Context, bookID, window string) (*BookPopularitySnapshot, error) {
	if s == nil || s.repo == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "popularity service not configured")
	}
	if window == "" {
		window = Window7d
	}
	snap, err := s.repo.GetByBook(ctx, bookID, window)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return snap, nil
}
