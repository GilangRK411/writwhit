// Package popularity — service.go: read-side service for popularity endpoints.
// Reads snapshots (popular/trending/hot/rising/top-rated/discussed/finished) +
// books table (new). No real-time computation — all O(limit) index scans.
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

// BookSummary is the lightweight wire representation. Discovery surface, not
// a detail page — callers follow up with GET /books/:id for full payload.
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

type Service struct {
	db     *gorm.DB
	repo   Repository
	logger *zap.Logger
}

func NewService(db *gorm.DB, repo Repository, log *zap.Logger) *Service {
	if db == nil {
		db = database.GetDB()
	}
	if log == nil {
		log = logger.L
	}
	return &Service{db: db, repo: repo, logger: log}
}

// ListPopular returns books ordered by composite score. window defaults to 7d.
func (s *Service) ListPopular(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if window == "" {
		window = Window7d
	}
	return s.listBySort(ctx, SortByScore, window, limit, offset)
}

// ListTrending is an alias for ListBySort(SortByScore, 1d). 1d surfaces
// real-time virality (last 24h) — distinct from "popular" (default 7d).
func (s *Service) ListTrending(ctx context.Context, limit, offset int) ([]BookSummary, error) {
	return s.listBySort(ctx, SortByScore, Window1d, limit, offset)
}

// ListHot returns books with momentum + volume (velocity×2 + reads), 7d default.
func (s *Service) ListHot(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if window == "" {
		window = Window7d
	}
	return s.listBySort(ctx, SortByHot, window, limit, offset)
}

// ListRising returns fast-climbing books (velocity only), 7d default.
// minEventsThreshold=5 filters single-event false positives.
func (s *Service) ListRising(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if window == "" {
		window = Window7d
	}
	return s.listBySort(ctx, SortByRising, window, limit, offset)
}

// ListTopRated returns books sorted by Bayesian rating, "all" default.
func (s *Service) ListTopRated(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if window == "" {
		window = WindowAll
	}
	return s.listBySort(ctx, SortByTopRated, window, limit, offset)
}

// ListDiscussed returns books sorted by comment volume, 7d default.
// minEventsThreshold=3 filters books with only 1-2 comments.
func (s *Service) ListDiscussed(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if window == "" {
		window = Window7d
	}
	return s.listBySort(ctx, SortByDiscussed, window, limit, offset)
}

// ListFinished returns books sorted by read-through rate, "all" default.
// No is_completed filter — ongoing books can still have high completion rates.
func (s *Service) ListFinished(ctx context.Context, window string, limit, offset int) ([]BookSummary, error) {
	if window == "" {
		window = WindowAll
	}
	return s.listBySort(ctx, SortByFinished, window, limit, offset)
}

// listBySort is the shared backend for all snapshot-based endpoints.
// Validates window, fetches snapshots by sort mode, joins books + authors,
// returns BookSummary slice preserving the snapshot's sort order.
func (s *Service) listBySort(ctx context.Context, sort SortMode, window string, limit, offset int) ([]BookSummary, error) {
	if s == nil || s.repo == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "popularity service not configured")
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

	// 1. Fetch snapshots ordered by sort mode.
	snapshots, err := s.repo.ListByWindow(ctx, window, WeightVersion, sort, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("list snapshots: %w", err)
	}
	if len(snapshots) == 0 {
		return []BookSummary{}, nil
	}

	// 2. Collect book IDs.
	bookIDs := make([]string, len(snapshots))
	for i, snap := range snapshots {
		bookIDs[i] = snap.BookID
	}

	// 3. Fetch book rows + authors in 2 batched queries (no N+1).
	return s.joinBookSummaries(ctx, snapshots, bookIDs, window)
}

// joinBookSummaries fetches book + author rows for the given snapshot set and
// builds BookSummary entries, preserving the snapshot's sort order.
func (s *Service) joinBookSummaries(ctx context.Context, snapshots []*BookPopularitySnapshot, bookIDs []string, window string) ([]BookSummary, error) {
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

// ListNew returns books ordered by created_at DESC. Direct query against books
// table — no snapshot involvement. Public books only (is_public=true).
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

// GetSnapshot returns the snapshot for a single book + window.
// Used by the book detail page's popularity badge.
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
