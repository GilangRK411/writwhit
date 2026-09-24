// Package preferences — service.go: business logic for preference management
// + the "Top Picks For You" recommendation endpoint.
package preferences

import (
	"context"
	"fmt"
	"math"
	"net/http"
	"sync"
	"time"

	"go.uber.org/zap"
	"gorm.io/gorm"

	"github.com/writwhit/backend/main/controller/category"
	"github.com/writwhit/backend/main/controller/tag"
	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/modules/popularity"
	"github.com/writwhit/backend/main/utils"
)

// MaxTags / MaxCategories enforce the per-user preference limit.
const (
	MaxTags       = 5
	MaxCategories = 3
)

// cacheTTL bounds how long a cached recommendation result is served before
// recomputation. 5 min balances freshness (popularity scorer updates 7d=5min)
// against compute cost (re-ranking is ~50ms for 60 candidates).
const cacheTTL = 5 * time.Minute

// PopularFetcher is the minimal interface from popularity.Service.
type PopularFetcher interface {
	ListPopular(ctx context.Context, window string, limit, offset int) ([]popularity.BookSummary, error)
}

// PreferencesResponse is the wire body for GET /users/me/preferences.
type PreferencesResponse struct {
	Tags       []PreferenceItem `json:"tags"`
	Categories []PreferenceItem `json:"categories"`
}

// SetPreferencesRequest is the wire body for POST /users/me/preferences.
// Both fields required (can be empty arrays). Slugs are resolved to IDs.
type SetPreferencesRequest struct {
	Tags       []string `json:"tags" binding:"required"`
	Categories []string `json:"categories" binding:"required"`
}

type Service struct {
	db       *gorm.DB
	repo     Repository
	tags     tag.Repository
	cats     category.Repository
	pop      PopularFetcher
	affinity AffinityFetcher
	privacy  PrivacyRepo
	logger   *zap.Logger
	cache    sync.Map
}

// AffinityFetcher is the minimal interface from the affinity module.
// Returns implicit preference scores per tag/category for the hybrid formula.
// When nil (Phase A mode), ListForYou uses explicit preferences only.
type AffinityFetcher interface {
	GetTagAffinity(ctx context.Context, userID string) (map[string]float64, error)
	GetCategoryAffinity(ctx context.Context, userID string) (map[string]float64, error)
}

func NewService(db *gorm.DB, repo Repository, tags tag.Repository, cats category.Repository, pop PopularFetcher, aff AffinityFetcher, priv PrivacyRepo, log *zap.Logger) *Service {
	if db == nil {
		db = database.GetDB()
	}
	if log == nil {
		log = logger.L
	}
	return &Service{db: db, repo: repo, tags: tags, cats: cats, pop: pop, affinity: aff, privacy: priv, logger: log}
}

// SetPreferences validates + resolves slugs → IDs + upserts both tables.
// Invalidates the recommendation cache for this user.
func (s *Service) SetPreferences(ctx context.Context, userID string, req SetPreferencesRequest) error {
	if s == nil || s.repo == nil {
		return utils.New(http.StatusServiceUnavailable, "preferences service not configured")
	}
	if userID == "" {
		return utils.ErrBadRequest
	}
	if len(req.Tags) > MaxTags {
		return utils.New(http.StatusBadRequest, fmt.Sprintf("too many tags (%d, max %d)", len(req.Tags), MaxTags))
	}
	if len(req.Categories) > MaxCategories {
		return utils.New(http.StatusBadRequest, fmt.Sprintf("too many categories (%d, max %d)", len(req.Categories), MaxCategories))
	}
	tagSlugs := dedupe(req.Tags)
	catSlugs := dedupe(req.Categories)
	tagIDs, err := s.resolveTagSlugs(ctx, tagSlugs)
	if err != nil {
		return err
	}
	catIDs, err := s.resolveCategorySlugs(ctx, catSlugs)
	if err != nil {
		return err
	}
	if err := s.repo.SetTags(ctx, userID, tagIDs); err != nil {
		return fmt.Errorf("set tags: %w", err)
	}
	if err := s.repo.SetCategories(ctx, userID, catIDs); err != nil {
		return fmt.Errorf("set categories: %w", err)
	}
	s.cache.Delete(userID)
	return nil
}

// GetPreferences returns the user's preferred tags + categories (joined).
func (s *Service) GetPreferences(ctx context.Context, userID string) (*PreferencesResponse, error) {
	if s == nil || s.repo == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "preferences service not configured")
	}
	tags, err := s.repo.GetPreferredTags(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get tags: %w", err)
	}
	cats, err := s.repo.GetPreferredCategories(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get categories: %w", err)
	}
	return &PreferencesResponse{Tags: tags, Categories: cats}, nil
}

// ClearPreferences deletes all user preferences. Invalidates cache.
func (s *Service) ClearPreferences(ctx context.Context, userID string) error {
	if err := s.repo.DeleteAll(ctx, userID); err != nil {
		return err
	}
	s.cache.Delete(userID)
	return nil
}

// cachedRec is the cache entry for recommendation results.
type cachedRec struct {
	books    []popularity.BookSummary
	cachedAt time.Time
}

// ListForYou returns personalized book recommendations.
// Falls back to popular 30d if user has no preferences.
func (s *Service) ListForYou(ctx context.Context, userID string, limit int) ([]popularity.BookSummary, error) {
	if s == nil || s.pop == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "preferences service not configured")
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if v, ok := s.cache.Load(userID); ok {
		c := v.(cachedRec)
		if time.Since(c.cachedAt) < cacheTTL {
			return c.books, nil
		}
	}
	tagIDs, _ := s.repo.GetTagIDs(ctx, userID)
	catIDs, _ := s.repo.GetCategoryIDs(ctx, userID)
	var tagAffinity, catAffinity map[string]float64
	if s.affinity != nil {
		tagAffinity, _ = s.affinity.GetTagAffinity(ctx, userID)
		catAffinity, _ = s.affinity.GetCategoryAffinity(ctx, userID)
	}
	if len(tagIDs) == 0 && len(catIDs) == 0 && len(tagAffinity) == 0 && len(catAffinity) == 0 {
		books, err := s.pop.ListPopular(ctx, popularity.Window30d, limit, 0)
		if err != nil {
			return nil, err
		}
		s.cache.Store(userID, cachedRec{books, time.Now()})
		return books, nil
	}
	candidates, err := s.pop.ListPopular(ctx, popularity.Window30d, limit*3, 0)
	if err != nil {
		return nil, err
	}
	if len(candidates) == 0 {
		return []popularity.BookSummary{}, nil
	}
	bookIDs := make([]string, 0, len(candidates))
	for _, c := range candidates {
		bookIDs = append(bookIDs, c.ID)
	}
	bookTags := s.fetchBookTagsBatch(ctx, bookIDs)
	bookCats := s.fetchBookCatsBatch(ctx, bookIDs)
	excludeSet := s.fetchExcludedBookIDs(ctx, userID)
	userTagSet := toSet(tagIDs)
	userCatSet := toSet(catIDs)
	ranked := make([]scoredEntry, 0, len(candidates))
	for i, c := range candidates {
		if excludeSet[c.ID] {
			continue
		}
		tagScore := hybridScore(bookTags[c.ID], userTagSet, tagAffinity)
		catScore := hybridScore(bookCats[c.ID], userCatSet, catAffinity)
		bonus := 0.3*tagScore + 0.2*catScore
		if bonus > 1.0 {
			bonus = 1.0
		}
		personalScore := c.Score * (1 + bonus)
		ranked = append(ranked, scoredEntry{i, personalScore})
	}
	sortByScoreDesc(ranked)
	if len(ranked) > limit {
		ranked = ranked[:limit]
	}
	out := make([]popularity.BookSummary, 0, len(ranked))
	for _, r := range ranked {
		out = append(out, candidates[r.idx])
	}
	s.cache.Store(userID, cachedRec{out, time.Now()})
	return out, nil
}

// --- helpers ---
func (s *Service) resolveTagSlugs(ctx context.Context, slugs []string) ([]string, error) {
	ids := make([]string, 0, len(slugs))
	for _, slug := range slugs {
		t, err := s.tags.FindBySlug(ctx, slug)
		if err != nil {
			return nil, utils.New(http.StatusBadRequest, fmt.Sprintf("tag %q not found", slug))
		}
		ids = append(ids, t.ID)
	}
	return ids, nil
}

func (s *Service) resolveCategorySlugs(ctx context.Context, slugs []string) ([]string, error) {
	ids := make([]string, 0, len(slugs))
	for _, slug := range slugs {
		c, err := s.cats.FindBySlug(ctx, slug)
		if err != nil {
			return nil, utils.New(http.StatusBadRequest, fmt.Sprintf("category %q not found", slug))
		}
		ids = append(ids, c.ID)
	}
	return ids, nil
}

// fetchBookTagsBatch returns map[bookID][]tagID for the given book IDs.
// Queries book_pivot_tags directly (gorm many2many junction table).
func (s *Service) fetchBookTagsBatch(ctx context.Context, bookIDs []string) map[string][]string {
	out := make(map[string][]string)
	if len(bookIDs) == 0 {
		return out
	}
	var rows []struct {
		BookID string `gorm:"column:book_id"`
		TagID  string `gorm:"column:tag_id"`
	}
	if err := s.db.WithContext(ctx).
		Table("book_pivot_tags").
		Select("book_id, tag_id").
		Where("book_id IN ?", bookIDs).
		Find(&rows).Error; err != nil {
		s.logger.Warn("preferences: fetch book tags batch failed", zap.Error(err))
		return out
	}
	for _, r := range rows {
		out[r.BookID] = append(out[r.BookID], r.TagID)
	}
	return out
}

// fetchBookCatsBatch returns map[bookID][]categoryID.
func (s *Service) fetchBookCatsBatch(ctx context.Context, bookIDs []string) map[string][]string {
	out := make(map[string][]string)
	if len(bookIDs) == 0 {
		return out
	}
	var rows []struct {
		BookID     string `gorm:"column:book_id"`
		CategoryID string `gorm:"column:category_id"`
	}
	if err := s.db.WithContext(ctx).
		Table("book_pivot_categories").
		Select("book_id, category_id").
		Where("book_id IN ?", bookIDs).
		Find(&rows).Error; err != nil {
		s.logger.Warn("preferences: fetch book cats batch failed", zap.Error(err))
		return out
	}
	for _, r := range rows {
		out[r.BookID] = append(out[r.BookID], r.CategoryID)
	}
	return out
}

// fetchExcludedBookIDs returns a set of book IDs the user authored or read.
// Used to filter candidates so "for-you" doesn't recommend already-read books.
func (s *Service) fetchExcludedBookIDs(ctx context.Context, userID string) map[string]bool {
	excluded := make(map[string]bool)
	// Authored books.
	var authoredIDs []string
	s.db.WithContext(ctx).
		Table("books").
		Where("user_id = ? AND deleted_at IS NULL", userID).
		Pluck("id", &authoredIDs)
	for _, id := range authoredIDs {
		excluded[id] = true
	}
	var readIDs []string
	s.db.WithContext(ctx).
		Table("chapter_reading_progress").
		Distinct("book_id").
		Where("user_id = ?", userID).
		Pluck("book_id", &readIDs)
	for _, id := range readIDs {
		excluded[id] = true
	}
	return excluded
}

// --- pure helpers ---
func dedupe(s []string) []string {
	seen := make(map[string]bool, len(s))
	out := make([]string, 0, len(s))
	for _, v := range s {
		if !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}
	return out
}

func toSet(s []string) map[string]bool {
	m := make(map[string]bool, len(s))
	for _, v := range s {
		m[v] = true
	}
	return m
}

// hybridScore computes the hybrid taste match score for a book's tag/category
// list against the user's preferences.
func hybridScore(bookIDs []string, explicitSet map[string]bool, implicitAffinity map[string]float64) float64 {
	if len(bookIDs) == 0 || (len(explicitSet) == 0 && len(implicitAffinity) == 0) {
		return 0
	}
	var total float64
	for _, id := range bookIDs {
		if explicitSet[id] {
			total += 1.0
		}
		if implicitAffinity != nil {
			if aff, ok := implicitAffinity[id]; ok && aff > 0 {
				total += math.Log1p(aff)
			}
		}
	}
	normalized := total / float64(len(bookIDs))
	if normalized > 1.0 {
		normalized = 1.0
	}
	return normalized
}

type scoredEntry struct {
	idx   int
	score float64
}

func sortByScoreDesc(s []scoredEntry) {
	for i := 1; i < len(s); i++ {
		for j := i; j > 0 && s[j].score > s[j-1].score; j-- {
			s[j], s[j-1] = s[j-1], s[j]
		}
	}
}
