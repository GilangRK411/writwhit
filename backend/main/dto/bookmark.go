// Package dto — bookmark.go defines request/response DTOs for the bookmark
// domain. A bookmark records that a user has saved a book to one of their
// bookmark folders (the default "Reading List" or a custom-named folder).
//
// Wire types only — GORM models live in main/controller/bookmark.
package dto

import "time"

// --- Bookmark folders ---

// CreateFolderRequest is the body of POST /users/me/bookmarks/folders. Name
// is required and must be 1-100 chars.
type CreateFolderRequest struct {
	Name string `json:"name" binding:"required,min=1,max=100"`
}

// RenameFolderRequest is the body of PATCH /users/me/bookmarks/folders/:id.
type RenameFolderRequest struct {
	Name string `json:"name" binding:"required,min=1,max=100"`
}

// BookmarkFolderResponse is the canonical bookmark-folder representation.
// BookmarkCount is the number of bookmarks currently in the folder
// (computed via COUNT(*) on the bookmarks table — not denormalized).
type BookmarkFolderResponse struct {
	ID             string    `json:"id"`
	Name           string    `json:"name"`
	IsDefault      bool      `json:"is_default"`
	BookmarkCount  int       `json:"bookmark_count"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// --- Bookmarks ---

// BookmarkRequest is the body of POST /books/:id/bookmark. FolderID is
// optional — when empty, the bookmark lands in the user's default
// "Reading List" folder.
type BookmarkRequest struct {
	FolderID string `json:"folder_id,omitempty"`
}

// BookmarkResponse is the canonical bookmark representation. The nested
// Book field carries the enriched book payload (title, cover, author name,
// counts, ...) so the client can render a bookmark card without a second
// round-trip. When the underlying book has been deleted, Book is the zero
// value (caller may choose to filter such rows out).
type BookmarkResponse struct {
	ID        string        `json:"id"`
	BookID    string        `json:"book_id"`
	FolderID  string        `json:"folder_id"`
	CreatedAt time.Time     `json:"created_at"`
	Book      BookResponse  `json:"book"`
}
