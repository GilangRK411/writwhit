// Package book — model.go defines the GORM model for the Book entity. A
// book belongs to a user (the author) and is the top-level container for
// chapters, arcs, and (transitively) paragraphs. The model self-registers
// with the database package via init() so AutoMigrate picks it up.
//
// Categories and Tags are stored via GORM many2many relationships (junction
// tables book_categories and book_tags). This lets us:
//   - maintain denormalized use_count / click_count counters on the master
//     Category / Tag rows (atomic SQL increments, not full-table scans);
//   - list all categories/tags for the frontend picker without scanning books;
//   - filter books by category/tag via indexed JOIN queries.
//
// Semantic distinction:
//   - Category = broad topic (e.g. "Fantasy", "Romance", "Sci-Fi") — predefined
//   - Tags     = specific topic (e.g. "magic", "dragons") — user-generated,
//                upserted by name so duplicates collapse to one row.
package book

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/controller/category"
        "github.com/writwhit/backend/main/controller/tag"
        "github.com/writwhit/backend/main/controller/bookcharacter"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// Book is the GORM model for the books table.
type Book struct {
        ID            string             `gorm:"primaryKey;type:text" json:"id"`
        Title         string             `gorm:"size:200;not null;index" json:"title"`
        Description   string             `gorm:"type:text" json:"description"`
        CoverURL      string             `gorm:"size:500" json:"cover_url"`
        Language      string             `gorm:"size:16;default:'en'" json:"language"`
        AuthorID      string             `gorm:"column:user_id;size:36;not null;index" json:"user_id"`
        Categories    []category.Category `gorm:"many2many:book_pivot_categories;" json:"categories"`
        Tags          []tag.Tag           `gorm:"many2many:book_pivot_tags;" json:"tags"`
        BookCharacters []bookcharacter.BookCharacter     `gorm:"foreignKey:BookID" json:"characters"`
        IsPublic      bool               `gorm:"default:false;index" json:"is_public"`
        IsCompleted   bool               `gorm:"default:false" json:"is_completed"`
        AdultMode     bool               `gorm:"default:false;index" json:"adult_mode"`
        ChapterCount  int                `gorm:"default:0" json:"chapter_count"`
        WordCount     int                `gorm:"default:0" json:"word_count"`
        FollowerCount int                `gorm:"default:0" json:"follower_count"`
        LikeCount     int                `gorm:"default:0" json:"like_count"`
        RatingCount   int                `gorm:"default:0" json:"rating_count"`
        RatingSum     int                `gorm:"default:0" json:"rating_sum"`
        CommentCount   int                `gorm:"default:0" json:"comment_count"`
        Status        string             `gorm:"size:20;default:'draft';index" json:"status"`
        CreatedAt     time.Time          `json:"created_at"`
        UpdatedAt     time.Time          `json:"updated_at"`
        DeletedAt     gorm.DeletedAt    `gorm:"index" json:"-"`
}

// TableName returns the books table name.
func (Book) TableName() string { return "books" }

// ToDTO converts the model into the canonical wire representation. Categories
// and Tags are mapped to their lightweight summary forms. Chapter / word /
// follower counts come from the denormalised columns on the model (kept in
// sync by the chapter + follower services). AuthorName is left blank — the
// service layer fills it in via the AuthorResolver.
func (b *Book) ToDTO() dto.BookResponse {
        cats := make([]dto.CategorySummary, 0, len(b.Categories))
        for i := range b.Categories {
                cats = append(cats, b.Categories[i].ToSummary())
        }
        tags := make([]dto.TagSummary, 0, len(b.Tags))
        for i := range b.Tags {
                tags = append(tags, b.Tags[i].ToSummary())
        }
        chars := make([]dto.BookCharacterResponse, 0, len(b.BookCharacters))
        for i := range b.BookCharacters {
                chars = append(chars, b.BookCharacters[i].ToDTO())
        }
        return dto.BookResponse{
                ID:             b.ID,
                Title:          b.Title,
                Description:    b.Description,
                CoverURL:       b.CoverURL,
                Language:       b.Language,
                AuthorID:       b.AuthorID,
                AuthorName:     "",
                Categories:     cats,
                Tags:           tags,
                BookCharacters: chars,
                IsPublic:       b.IsPublic,
                IsCompleted:    b.IsCompleted,
                AdultMode:      b.AdultMode,
                ChapterCount:   b.ChapterCount,
                WordCount:      b.WordCount,
                FollowerCount:  b.FollowerCount,
                LikeCount:      b.LikeCount,
                RatingCount:    b.RatingCount,
                RatingAvg:      ratingAvg(b.RatingCount, b.RatingSum),
                CommentCount:   b.CommentCount,
                CreatedAt:      b.CreatedAt,
                UpdatedAt:      b.UpdatedAt,
        }
}

// ToDTOWithCounts is an alias for ToDTO that accepts caller-supplied counts
// for chapter / word / follower counts. Useful when the service has just
// recomputed them and wants the freshest values reflected in the response
// (the stored columns are eventually consistent). AuthorName is also set
// here so callers can populate it without mutating the model.
func (b *Book) ToDTOWithCounts(chapters, words, followers int) dto.BookResponse {
        resp := b.ToDTO()
        resp.ChapterCount = chapters
        resp.WordCount = words
        resp.FollowerCount = followers
        return resp
}

// BeforeCreate seeds the primary key (UUID) and defaults for status /
// language when the caller hasn't set them.
func (b *Book) BeforeCreate(tx *gorm.DB) error {
        if b.ID == "" {
                b.ID = uuid.NewString()
        }
        if b.Status == "" {
                b.Status = "draft"
        }
        if b.Language == "" {
                b.Language = "en"
        }
        return nil
}

// ratingAvg returns the average rating (sum / count), rounded to 2 decimals.
// Returns 0 when count is 0 to avoid division-by-zero.
func ratingAvg(count, sum int) float64 {
        if count == 0 {
                return 0
        }
        avg := float64(sum) / float64(count)
        // Round to 2 decimal places for a clean JSON output.
        return float64(int(avg*100)) / 100
}

// init registers the Book model with the database package so AutoMigrate
// picks it up. Idempotent.
func init() {
        database.RegisterModels(&Book{})
}