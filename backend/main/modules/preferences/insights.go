// Package preferences — insights.go: analytics dashboard for the user.
//
// GET /api/v1/users/me/insights — returns the user's implicit taste profile
// (top tags/categories by affinity), reading stats, and favorite authors.
// Useful for the user to understand what the system has learned about them.
package preferences

import (
	"context"
	"net/http"

	"github.com/writwhit/backend/main/utils"
)

// InsightsResponse is the wire body for GET /users/me/insights.
type InsightsResponse struct {
	TopTags         []TagInsight      `json:"top_tags"`
	TopCategories   []CategoryInsight `json:"top_categories"`
	ReadingStats    ReadingStats      `json:"reading_stats"`
	FavoriteAuthors []AuthorInsight   `json:"favorite_authors"`
}

type TagInsight struct {
	ID       string  `gorm:"column:id" json:"id"`
	Slug     string  `gorm:"column:slug" json:"slug"`
	Name     string  `gorm:"column:name" json:"name"`
	Affinity float64 `gorm:"column:affinity" json:"affinity"`
}

type CategoryInsight struct {
	ID       string  `gorm:"column:id" json:"id"`
	Slug     string  `gorm:"column:slug" json:"slug"`
	Name     string  `gorm:"column:name" json:"name"`
	Affinity float64 `gorm:"column:affinity" json:"affinity"`
}

type ReadingStats struct {
	TotalBooksStarted   int `gorm:"column:total_books_started" json:"total_books_started"`
	TotalChaptersRead   int `gorm:"column:total_chapters_read" json:"total_chapters_read"`
	TotalBooksCompleted int `gorm:"column:total_books_completed" json:"total_books_completed"`
}

type AuthorInsight struct {
	ID        string `gorm:"column:id" json:"id"`
	Name      string `gorm:"column:display_name" json:"name"`
	Username  string `gorm:"column:username" json:"username"`
	BookCount int    `gorm:"column:book_count" json:"book_count"`
}

// GetInsights returns the user's analytics dashboard: top tags/categories
// (by implicit affinity), reading stats, and favorite authors.
func (s *Service) GetInsights(ctx context.Context, userID string) (*InsightsResponse, error) {
	if s == nil || s.db == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if userID == "" {
		return nil, utils.ErrBadRequest
	}

	resp := &InsightsResponse{
		TopTags:         []TagInsight{},
		TopCategories:   []CategoryInsight{},
		FavoriteAuthors: []AuthorInsight{},
	}

	// 1. Top tags from affinity (Phase B — skipped if affinity not wired).
	if s.affinity != nil {
		tagAffinity, _ := s.affinity.GetTagAffinity(ctx, userID)
		if len(tagAffinity) > 0 {
			resp.TopTags = s.fetchTopTags(ctx, tagAffinity)
		}
		catAffinity, _ := s.affinity.GetCategoryAffinity(ctx, userID)
		if len(catAffinity) > 0 {
			resp.TopCategories = s.fetchTopCategories(ctx, catAffinity)
		}
	}

	// 2. Reading stats (from chapter_reading_progress).
	resp.ReadingStats = s.fetchReadingStats(ctx, userID)

	// 3. Favorite authors (authors of books the user has read).
	resp.FavoriteAuthors = s.fetchFavoriteAuthors(ctx, userID)

	return resp, nil
}

// fetchTopTags returns top 5 tags by affinity, joined with book_tags for slug/name.
func (s *Service) fetchTopTags(ctx context.Context, affinity map[string]float64) []TagInsight {
	if len(affinity) == 0 {
		return []TagInsight{}
	}
	tagIDs := make([]string, 0, len(affinity))
	for id := range affinity {
		tagIDs = append(tagIDs, id)
	}
	var rows []TagInsight
	if err := s.db.WithContext(ctx).
		Table("book_tags").
		Select("id, slug, name").
		Where("id IN ? AND deleted_at IS NULL", tagIDs).
		Find(&rows).Error; err != nil {
		s.logger.Warn("insights: fetch top tags failed")
		return []TagInsight{}
	}
	for i := range rows {
		rows[i].Affinity = affinity[rows[i].ID]
	}
	for i := 1; i < len(rows); i++ {
		for j := i; j > 0 && rows[j].Affinity > rows[j-1].Affinity; j-- {
			rows[j], rows[j-1] = rows[j-1], rows[j]
		}
	}
	if len(rows) > 5 {
		rows = rows[:5]
	}
	return rows
}

// fetchTopCategories returns top 3 categories by affinity.
func (s *Service) fetchTopCategories(ctx context.Context, affinity map[string]float64) []CategoryInsight {
	if len(affinity) == 0 {
		return []CategoryInsight{}
	}
	catIDs := make([]string, 0, len(affinity))
	for id := range affinity {
		catIDs = append(catIDs, id)
	}
	var rows []CategoryInsight
	if err := s.db.WithContext(ctx).
		Table("book_categories").
		Select("id, slug, name").
		Where("id IN ? AND deleted_at IS NULL", catIDs).
		Find(&rows).Error; err != nil {
		s.logger.Warn("insights: fetch top categories failed")
		return []CategoryInsight{}
	}
	for i := range rows {
		rows[i].Affinity = affinity[rows[i].ID]
	}
	for i := 1; i < len(rows); i++ {
		for j := i; j > 0 && rows[j].Affinity > rows[j-1].Affinity; j-- {
			rows[j], rows[j-1] = rows[j-1], rows[j]
		}
	}
	if len(rows) > 3 {
		rows = rows[:3]
	}
	return rows
}

// fetchReadingStats returns the user's reading statistics.
func (s *Service) fetchReadingStats(ctx context.Context, userID string) ReadingStats {
	var stats ReadingStats
	err := s.db.WithContext(ctx).
		Table("chapter_reading_progress").
		Select(`
                        COUNT(DISTINCT book_id) AS total_books_started,
                        COUNT(DISTINCT chapter_id) AS total_chapters_read,
                        COUNT(DISTINCT CASE WHEN completed_at IS NOT NULL THEN book_id END) AS total_books_completed
                `).
		Where("user_id = ?", userID).
		Scan(&stats).Error
	if err != nil {
		s.logger.Warn("insights: fetch reading stats failed")
	}
	return stats
}

// fetchFavoriteAuthors returns top 5 authors whose books the user has read.
func (s *Service) fetchFavoriteAuthors(ctx context.Context, userID string) []AuthorInsight {
	var authors []AuthorInsight
	err := s.db.WithContext(ctx).
		Table("chapter_reading_progress crp").
		Select("u.id, u.display_name, u.username, COUNT(DISTINCT b.id) AS book_count").
		Joins("JOIN books b ON b.id = crp.book_id").
		Joins("JOIN users u ON u.id = b.user_id").
		Where("crp.user_id = ?", userID).
		Group("u.id, u.display_name, u.username").
		Order("book_count DESC").
		Limit(5).
		Find(&authors).Error
	if err != nil {
		s.logger.Warn("insights: fetch favorite authors failed")
		return []AuthorInsight{}
	}
	return authors
}
