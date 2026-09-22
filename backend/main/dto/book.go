// Package dto — chapter.go defines request/response DTOs for books,
// chapters, paragraphs, and arcs. These are wire types only; GORM models
// live in main/controller/{book,chapter,paragraph,arc} (Task 4).
package dto

import "time"

// --- Books ---

// CreateBookRequest is the body of POST /books.
type CreateBookRequest struct {
	Title          string   `json:"title"        binding:"required,min=1,max=200"`
	Description    string   `json:"description"  binding:"omitempty,max=2000"`
	CoverURL       string   `json:"cover_url"    binding:"omitempty,url"`
	Language       string   `json:"language"      binding:"omitempty,max=64"`
	TargetAudience string   `json:"target_audience" binding:"omitempty,max=16"`
	CategorySlugs  []string `json:"category_slugs" binding:"omitempty,dive,max=64"`
	Tags           []string `json:"tags"         binding:"omitempty,dive,max=32"`
	IsPublic       bool     `json:"is_public"`
	AdultMode      bool     `json:"adult_mode"`
}

// UpdateBookRequest is the body of PATCH /books/:id. Pointer fields so
// omitted fields aren't touched.
type UpdateBookRequest struct {
	Title          *string  `json:"title,omitempty"`
	Description    *string  `json:"description,omitempty"`
	CoverURL       *string  `json:"cover_url,omitempty"`
	Language       *string  `json:"language,omitempty"`
	TargetAudience *string  `json:"target_audience,omitempty"`
	CategorySlugs  []string `json:"category_slugs,omitempty"`
	Tags           []string `json:"tags,omitempty"`
	IsPublic       *bool    `json:"is_public,omitempty"`
	AdultMode      *bool    `json:"adult_mode,omitempty"`
}

// SetAdultModeRequest is the optional body of PATCH /books/:id/adult-mode.
// When the body is empty (or adult_mode is omitted) the flag toggles.
type SetAdultModeRequest struct {
	AdultMode *bool `json:"adult_mode"`
}

// BookResponse is the canonical book representation. AuthorID + AuthorName +
// AuthorUsername are denormalized for client convenience.
type BookResponse struct {
	ID             string                  `json:"id"`
	Title          string                  `json:"title"`
	Description    string                  `json:"description"`
	CoverURL       string                  `json:"cover_url"`
	Language       string                  `json:"language"`
	TargetAudience string                  `json:"target_audience"`
	AuthorID       string                  `json:"user_id"`
	AuthorName     string                  `json:"author_name"`
	AuthorUsername string                  `json:"author_username"`
	AuthorPicture  string                  `json:"author_picture"`
	Categories     []CategorySummary       `json:"categories"`
	Tags           []TagSummary            `json:"tags"`
	BookCharacters []BookCharacterResponse `json:"characters"`
	IsPublic       bool                    `json:"is_public"`
	IsCompleted    bool                    `json:"is_completed"`
	AdultMode      bool                    `json:"adult_mode"`
	ChapterCount   int                     `json:"chapter_count"`
	WordCount      int                     `json:"word_count"`
	FollowerCount  int                     `json:"follower_count"`
	LikeCount      int                     `json:"like_count"`
	RatingCount    int                     `json:"rating_count"`
	RatingAvg      float64                 `json:"rating_avg"`
	CommentCount   int                     `json:"comment_count"`
	CreatedAt      time.Time               `json:"created_at"`
	UpdatedAt      time.Time               `json:"updated_at"`
}

// --- Chapters ---

// CreateChapterRequest is the body of POST /books/:id/chapters.
type CreateChapterRequest struct {
	BookID  string  `json:"book_id" binding:"-"`
	Title   string  `json:"title"    binding:"required,min=1,max=200"`
	Summary string  `json:"summary"  binding:"omitempty,max=1000"`
	Order   int     `json:"order"`
	ArcID   *string `json:"arc_id,omitempty"`
}

// UpdateChapterRequest is the body of PATCH /chapters/:id.
type UpdateChapterRequest struct {
	Title   *string `json:"title,omitempty"`
	Summary *string `json:"summary,omitempty"`
	Order   *int    `json:"order,omitempty"`
	ArcID   *string `json:"arc_id,omitempty"`
	Status  *string `json:"status,omitempty"`
}

// ChapterResponse is the canonical chapter representation. Status is a
// string enum ("draft", "published", "archived") owned by the controller.
type ChapterResponse struct {
	ID          string    `json:"id"`
	BookID      string    `json:"book_id"`
	Title       string    `json:"title"`
	Summary     string    `json:"summary"`
	CoverURL    string    `json:"cover_url"`
	ArcID       string    `json:"arc_id,omitempty"`
	Status      string    `json:"status"`
	Order       int       `json:"order"`
	WordCount   int       `json:"word_count"`
	UpvoteCount int       `json:"upvote_count"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// UpdateProgressRequest is the body of POST /chapters/:id/progress.
type UpdateProgressRequest struct {
	Progress int `json:"progress" binding:"required"`
}

// ProgressResponse is returned by GET endpoints that surface the user's
// current reading progress for a chapter (e.g. "continue reading" UI).
type ProgressResponse struct {
	ChapterID   string     `json:"chapter_id"`
	BookID      string     `json:"book_id"`
	Progress    int        `json:"progress"`
	Completed   bool       `json:"completed"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	ReadAt      time.Time  `json:"read_at"`
}

// --- Paragraphs ---

// CreateParagraphRequest is the body of POST /chapters/:id/paragraphs.
type CreateParagraphRequest struct {
	ChapterID string `json:"chapter_id" binding:"-"`
	Content   string `json:"content"    binding:"required"`
	Order     int    `json:"order"`
	Type      string `json:"type"`
}

// UpdateParagraphRequest is the body of PATCH /paragraphs/:id.
type UpdateParagraphRequest struct {
	Content *string `json:"content,omitempty"`
	Order   *int    `json:"order,omitempty"`
	Type    *string `json:"type,omitempty"`
}

// ParagraphResponse is the canonical paragraph representation.
type ParagraphResponse struct {
	ID           string    `json:"id"`
	ChapterID    string    `json:"chapter_id"`
	Content      string    `json:"content"`
	Type         string    `json:"type"`
	Order        int       `json:"order"`
	CommentCount int       `json:"comment_count"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// --- Arcs ---

// CreateArcRequest is the body of POST /books/:id/arcs. Arcs are narrative
// groupings that span multiple chapters (e.g. "The Winter Arc").
type CreateArcRequest struct {
	BookID      string  `json:"book_id"    binding:"-"`
	Title       string  `json:"title"      binding:"required,min=1,max=200"`
	Description string  `json:"description" binding:"omitempty,max=2000"`
	Color       *string `json:"color,omitempty"`
	Order       int     `json:"order"`
}

// UpdateArcRequest is the body of PATCH /arcs/:id.
type UpdateArcRequest struct {
	Title       *string `json:"title,omitempty"`
	Description *string `json:"description,omitempty"`
	Color       *string `json:"color,omitempty"`
	Order       *int    `json:"order,omitempty"`
}

// ArcResponse is the canonical arc representation.
type ArcResponse struct {
	ID           string    `json:"id"`
	BookID       string    `json:"book_id"`
	Title        string    `json:"title"`
	Description  string    `json:"description"`
	Color        string    `json:"color,omitempty"`
	Order        int       `json:"order"`
	ChapterCount int       `json:"chapter_count"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// --- Book Characters ---

// CreateBookCharacterRequest is the body of POST /books/:id/characters. The
// BookID field is populated from the URL path param by the handler, so the
// client may omit it from the JSON body.
type CreateBookCharacterRequest struct {
	BookID         string `json:"book_id" binding:"-"`
	Name           string `json:"name"        binding:"required,min=1,max=200"`
	Description    string `json:"description" binding:"omitempty,max=2000"`
	Role           string `json:"role"        binding:"omitempty,max=64"`
	MoralAlignment string `json:"moral_alignment" binding:"omitempty,max=64"`
}

// UpdateBookCharacterRequest is the body of PATCH /characters/:id. Pointer
// fields so omitted fields are not modified (partial update).
type UpdateBookCharacterRequest struct {
	Name           *string `json:"name,omitempty"`
	Description    *string `json:"description,omitempty"`
	Role           *string `json:"role,omitempty"`
	MoralAlignment *string `json:"moral_alignment,omitempty"`
}

// BookCharacterResponse is the canonical book-character representation.
type BookCharacterResponse struct {
	ID             string    `json:"id"`
	BookID         string    `json:"book_id"`
	Name           string    `json:"name"`
	Description    string    `json:"description"`
	Role           string    `json:"role"`
	MoralAlignment string    `json:"moral_alignment"`
	PhotoURL       string    `json:"photo_url"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}