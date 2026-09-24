// Package preferences — discovery.go: discovery endpoints that surface books
// via different personalization angles.
//
// Endpoints:
//
//	GET /books/similar/:id      — books sharing tags/categories with book X
//	GET /books/because-you-read  — from user's reading history tag affinity
//	GET /books/hidden-gems       — low popularity + taste match
//	GET /tags/suggested          — tags to add to preferences (from read books)
package preferences

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/writwhit/backend/main/modules/popularity"
	"github.com/writwhit/backend/main/utils"
)

// SuggestedTag is the wire item for GET /tags/suggested.
type SuggestedTag struct {
	ID        string `gorm:"column:id" json:"id"`
	Slug      string `gorm:"column:slug" json:"slug"`
	Name      string `gorm:"column:name" json:"name"`
	Frequency int    `gorm:"column:frequency" json:"frequency"`
}

// fetchBookSummaries fetches book + author rows for the given book IDs and
// returns BookSummary entries. Shared by all discovery endpoints so they
// return the same wire shape as /books/popular.
func (s *Service) fetchBookSummaries(ctx context.Context, bookIDs []string) ([]popularity.BookSummary, error) {
	if len(bookIDs) == 0 {
		return []popularity.BookSummary{}, nil
	}
	var books []struct {
		ID          string `gorm:"column:id"`
		Title       string `gorm:"column:title"`
		CoverURL    string `gorm:"column:cover_url"`
		AuthorID    string `gorm:"column:user_id"`
		IsCompleted bool   `gorm:"column:is_completed"`
		AdultMode   bool   `gorm:"column:adult_mode"`
		CreatedAt   interface{}
	}
	if err := s.db.WithContext(ctx).
		Table("books").
		Select("id, title, cover_url, user_id, is_completed, adult_mode").
		Where("id IN ? AND deleted_at IS NULL", bookIDs).
		Find(&books).Error; err != nil {
		return nil, fmt.Errorf("fetch books: %w", err)
	}
	if len(books) == 0 {
		return []popularity.BookSummary{}, nil
	}

	// Batch author names.
	authorIDs := make([]string, 0, len(books))
	for _, b := range books {
		authorIDs = append(authorIDs, b.AuthorID)
	}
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
		s.logger.Warn("discovery: fetch authors failed")
	}
	authorMap := make(map[string]struct{ Name, User string }, len(users))
	for _, u := range users {
		authorMap[u.ID] = struct{ Name, User string }{u.DisplayName, u.Username}
	}

	out := make([]popularity.BookSummary, 0, len(books))
	for _, b := range books {
		a := authorMap[b.AuthorID]
		out = append(out, popularity.BookSummary{
			ID:             b.ID,
			Title:          b.Title,
			CoverURL:       b.CoverURL,
			AuthorID:       b.AuthorID,
			AuthorName:     a.Name,
			AuthorUsername: a.User,
			IsCompleted:    b.IsCompleted,
			AdultMode:      b.AdultMode,
		})
	}
	return out, nil
}

// ListSimilar returns books that share tags/categories with bookID.
// Public endpoint — no user context needed, but excludes user's read books
// when userID is non-empty (OptionalAuth use case).
func (s *Service) ListSimilar(ctx context.Context, userID, bookID string, limit int) ([]popularity.BookSummary, error) {
	if s == nil || s.db == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if bookID == "" {
		return nil, utils.ErrBadRequest
	}
	if limit <= 0 || limit > 50 {
		limit = 10
	}

	// 1. Get book's tags + categories (single batched call).
	tagMap := s.fetchBookTagsBatch(ctx, []string{bookID})
	catMap := s.fetchBookCatsBatch(ctx, []string{bookID})
	tagIDs := tagMap[bookID]
	catIDs := catMap[bookID]
	if len(tagIDs) == 0 && len(catIDs) == 0 {
		return []popularity.BookSummary{}, nil
	}

	// 2. Find similar books via UNION ALL (tag + category overlap).
	query := buildSimilarQuery(tagIDs, catIDs)
	args := buildSimilarArgs(tagIDs, catIDs, bookID, limit)
	var rows []struct {
		BookID  string  `gorm:"column:book_id"`
		Overlap float64 `gorm:"column:overlap"`
	}
	if err := s.db.WithContext(ctx).Raw(query, args...).Scan(&rows).Error; err != nil {
		return nil, fmt.Errorf("similar query: %w", err)
	}
	if len(rows) == 0 {
		return []popularity.BookSummary{}, nil
	}

	// 3. Collect book IDs + exclude user's read/authored books.
	bookIDs := make([]string, 0, len(rows))
	for _, r := range rows {
		bookIDs = append(bookIDs, r.BookID)
	}
	if userID != "" {
		excluded := s.fetchExcludedBookIDs(ctx, userID)
		filtered := bookIDs[:0]
		for _, id := range bookIDs {
			if !excluded[id] {
				filtered = append(filtered, id)
			}
		}
		bookIDs = filtered
		if len(bookIDs) == 0 {
			return []popularity.BookSummary{}, nil
		}
	}

	// 4. Fetch book summaries (preserving the overlap ordering).
	summaryByID := make(map[string]popularity.BookSummary)
	summaries, err := s.fetchBookSummaries(ctx, bookIDs)
	if err != nil {
		return nil, err
	}
	for _, sm := range summaries {
		summaryByID[sm.ID] = sm
	}
	out := make([]popularity.BookSummary, 0, len(bookIDs))
	for _, id := range bookIDs {
		if sm, ok := summaryByID[id]; ok {
			out = append(out, sm)
		}
	}
	return out, nil
}

// buildSimilarQuery constructs the UNION ALL SQL for tag + category overlap.
func buildSimilarQuery(tagIDs, catIDs []string) string {
	var parts []string
	if len(tagIDs) > 0 {
		placeholders := strings.Repeat("?,", len(tagIDs))
		placeholders = strings.TrimSuffix(placeholders, ",")
		parts = append(parts, fmt.Sprintf(
			"SELECT book_id, 1.0 AS overlap FROM book_pivot_tags WHERE tag_id IN (%s) AND book_id != ?", placeholders))
	}
	if len(catIDs) > 0 {
		placeholders := strings.Repeat("?,", len(catIDs))
		placeholders = strings.TrimSuffix(placeholders, ",")
		parts = append(parts, fmt.Sprintf(
			"SELECT book_id, 1.0 AS overlap FROM book_pivot_categories WHERE category_id IN (%s) AND book_id != ?", placeholders))
	}
	union := strings.Join(parts, " UNION ALL ")
	return fmt.Sprintf(
		"SELECT book_id, SUM(overlap) AS overlap FROM (%s) t GROUP BY book_id ORDER BY overlap DESC LIMIT ?",
		union)
}

// buildSimilarArgs builds the args slice for the UNION query.
func buildSimilarArgs(tagIDs, catIDs []string, excludeID string, limit int) []interface{} {
	var args []interface{}
	if len(tagIDs) > 0 {
		for _, id := range tagIDs {
			args = append(args, id)
		}
		args = append(args, excludeID)
	}
	if len(catIDs) > 0 {
		for _, id := range catIDs {
			args = append(args, id)
		}
		args = append(args, excludeID)
	}
	args = append(args, limit)
	return args
}

// ListBecauseYouRead returns books based on the user's reading history.
// Fetches tags from recently read books, then finds unread books with those tags.
func (s *Service) ListBecauseYouRead(ctx context.Context, userID string, limit int) ([]popularity.BookSummary, error) {
	if s == nil || s.db == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if userID == "" {
		return nil, utils.ErrBadRequest
	}
	if limit <= 0 || limit > 50 {
		limit = 10
	}

	// 1. Get user's recently read books (last 10).
	var readBookIDs []string
	if err := s.db.WithContext(ctx).
		Table("chapter_reading_progress").
		Distinct("book_id").
		Where("user_id = ?", userID).
		Order("read_at DESC").
		Limit(10).
		Pluck("book_id", &readBookIDs).Error; err != nil {
		return nil, fmt.Errorf("fetch read books: %w", err)
	}
	if len(readBookIDs) == 0 {
		return []popularity.BookSummary{}, nil
	}

	// 2. Get tags from those books, sorted by frequency.
	var tagRows []struct {
		TagID string `gorm:"column:tag_id"`
		Freq  int    `gorm:"column:freq"`
	}
	if err := s.db.WithContext(ctx).
		Table("book_pivot_tags").
		Select("tag_id, COUNT(DISTINCT book_id) AS freq").
		Where("book_id IN ?", readBookIDs).
		Group("tag_id").
		Order("freq DESC").
		Limit(10).
		Find(&tagRows).Error; err != nil {
		return nil, fmt.Errorf("fetch tag freq: %w", err)
	}
	if len(tagRows) == 0 {
		return []popularity.BookSummary{}, nil
	}

	// 3. Find unread books that have those tags.
	tagIDs := make([]string, 0, len(tagRows))
	for _, t := range tagRows {
		tagIDs = append(tagIDs, t.TagID)
	}
	excludeSet := s.fetchExcludedBookIDs(ctx, userID)

	var candidateRows []struct {
		BookID     string `gorm:"column:book_id"`
		MatchCount int    `gorm:"column:match_count"`
	}
	if err := s.db.WithContext(ctx).
		Table("book_pivot_tags").
		Select("book_id, COUNT(*) AS match_count").
		Where("tag_id IN ?", tagIDs).
		Group("book_id").
		Order("match_count DESC").
		Limit(limit * 3).
		Find(&candidateRows).Error; err != nil {
		return nil, fmt.Errorf("fetch candidates: %w", err)
	}

	// 4. Filter excluded + take top N.
	bookIDs := make([]string, 0, limit)
	for _, r := range candidateRows {
		if excludeSet[r.BookID] {
			continue
		}
		bookIDs = append(bookIDs, r.BookID)
		if len(bookIDs) >= limit {
			break
		}
	}
	return s.fetchBookSummaries(ctx, bookIDs)
}

// ListHiddenGems returns low-popularity books that match the user's taste.
// "Low popularity" = no snapshot OR events_count < 50.
// Re-ranked by hybrid taste match (same formula as ListForYou).
func (s *Service) ListHiddenGems(ctx context.Context, userID string, limit int) ([]popularity.BookSummary, error) {
	if s == nil || s.db == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if userID == "" {
		return nil, utils.ErrBadRequest
	}
	if limit <= 0 || limit > 50 {
		limit = 10
	}

	// 1. Get user's taste profile (explicit + implicit).
	tagIDs, _ := s.repo.GetTagIDs(ctx, userID)
	catIDs, _ := s.repo.GetCategoryIDs(ctx, userID)
	var tagAffinity, catAffinity map[string]float64
	if s.affinity != nil {
		tagAffinity, _ = s.affinity.GetTagAffinity(ctx, userID)
		catAffinity, _ = s.affinity.GetCategoryAffinity(ctx, userID)
	}
	if len(tagIDs) == 0 && len(catIDs) == 0 && len(tagAffinity) == 0 && len(catAffinity) == 0 {
		return []popularity.BookSummary{}, nil
	}

	// 2. Find books with low popularity that match at least 1 preferred tag.
	allTagIDs := unionIDs(tagIDs, tagAffinity)
	allCatIDs := unionIDs(catIDs, catAffinity)
	if len(allTagIDs) == 0 && len(allCatIDs) == 0 {
		return []popularity.BookSummary{}, nil
	}

	var rows []struct {
		BookID     string `gorm:"column:book_id"`
		MatchCount int    `gorm:"column:match_count"`
	}
	query := s.db.WithContext(ctx).
		Table("books b").
		Select("b.id AS book_id, COUNT(DISTINCT pt.tag_id) AS match_count").
		Joins("LEFT JOIN book_pivot_tags pt ON pt.book_id = b.id AND pt.tag_id IN ?", allTagIDs).
		Joins("LEFT JOIN book_popularity_snapshots s ON s.book_id = b.id AND s.\"window\" = 'all'").
		Where("b.is_public = ? AND b.deleted_at IS NULL", true).
		Where("b.user_id != ?", userID).
		Where("s.events_count IS NULL OR s.events_count < 50").
		Where("pt.tag_id IS NOT NULL").
		Group("b.id").
		Order("match_count DESC").
		Limit(limit * 3)
	if err := query.Find(&rows).Error; err != nil {
		return nil, fmt.Errorf("hidden gems query: %w", err)
	}
	if len(rows) == 0 {
		return []popularity.BookSummary{}, nil
	}

	excludeSet := s.fetchExcludedBookIDs(ctx, userID)
	bookIDs := make([]string, 0, limit)
	for _, r := range rows {
		if excludeSet[r.BookID] {
			continue
		}
		bookIDs = append(bookIDs, r.BookID)
		if len(bookIDs) >= limit {
			break
		}
	}
	return s.fetchBookSummaries(ctx, bookIDs)
}

// ListSuggestedTags returns tags the user might want to add to their preferences.
// Based on tags from books the user has read (but not already preferred).
func (s *Service) ListSuggestedTags(ctx context.Context, userID string, limit int) ([]SuggestedTag, error) {
	if s == nil || s.db == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if userID == "" {
		return nil, utils.ErrBadRequest
	}
	if limit <= 0 || limit > 20 {
		limit = 10
	}

	preferred, _ := s.repo.GetTagIDs(ctx, userID)

	q := s.db.WithContext(ctx).
		Table("book_pivot_tags pt").
		Select("t.id, t.slug, t.name, COUNT(DISTINCT pt.book_id) AS frequency").
		Joins("JOIN book_tags t ON t.id = pt.tag_id").
		Joins("JOIN chapter_reading_progress crp ON crp.book_id = pt.book_id AND crp.user_id = ?", userID).
		Where("t.deleted_at IS NULL").
		Group("t.id, t.slug, t.name").
		Order("frequency DESC").
		Limit(limit)
	if len(preferred) > 0 {
		q = q.Where("pt.tag_id NOT IN ?", preferred)
	}

	var tags []SuggestedTag
	if err := q.Find(&tags).Error; err != nil {
		return nil, fmt.Errorf("suggested tags query: %w", err)
	}
	return tags, nil
}

// unionIDs merges explicit tag IDs with implicit affinity map keys.
func unionIDs(explicitIDs []string, affinity map[string]float64) []string {
	seen := make(map[string]bool)
	out := make([]string, 0, len(explicitIDs)+len(affinity))
	for _, id := range explicitIDs {
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	for id := range affinity {
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out
}
