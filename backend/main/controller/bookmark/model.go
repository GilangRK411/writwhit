// Package bookmark — model.go defines the GORM models for the bookmark
// domain. The schema mirrors a YouTube-style bookmark system: each user has
// one or more "folders" (think playlists) and each folder holds bookmarks
// (think playlist items) pointing at a book.
//
// Tables:
//   - bookmark_folders  — a folder owned by a user. The default folder
//     ("Reading List") is created lazily on the user's first bookmark
//     operation; it cannot be renamed or deleted (IsDefault=true).
//   - bookmarks         — a (user, book, folder) tuple. The composite
//     unique index on (user_id, book_id, folder_id) allows a single book to
//     be bookmarked in MULTIPLE folders per user (one row per folder), while
//     preventing duplicates within the same folder.
//
// Both models self-register with the database package via init() so
// AutoMigrate picks them up.
package bookmark

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// BookmarkFolder is the GORM model for the bookmark_folders table.
type BookmarkFolder struct {
	ID        string         `gorm:"primaryKey;type:text" json:"id"`
	UserID    string         `gorm:"size:36;not null;uniqueIndex:idx_bookmark_folder_user_name,priority:1;index:idx_bookmark_folders_user_id" json:"user_id"`
	Name      string         `gorm:"size:100;not null;uniqueIndex:idx_bookmark_folder_user_name,priority:2" json:"name"`
	IsDefault bool           `gorm:"default:false" json:"is_default"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
}

// TableName returns the bookmark_folders table name.
func (BookmarkFolder) TableName() string { return "bookmark_folders" }

// BeforeCreate seeds the primary key (UUID) when empty.
func (f *BookmarkFolder) BeforeCreate(tx *gorm.DB) error {
	if f.ID == "" {
		f.ID = uuid.NewString()
	}
	return nil
}

// Bookmark is the GORM model for the bookmarks table. Hard delete (no DeletedAt).
type Bookmark struct {
	ID        string         `gorm:"primaryKey;type:text" json:"id"`
	UserID    string         `gorm:"size:36;not null;uniqueIndex:idx_bookmark_user_book_folder,priority:1;index:idx_bookmarks_user_id" json:"user_id"`
	BookID    string         `gorm:"size:36;not null;uniqueIndex:idx_bookmark_user_book_folder,priority:2;index:idx_bookmarks_book_id" json:"book_id"`
	FolderID  string         `gorm:"size:36;not null;uniqueIndex:idx_bookmark_user_book_folder,priority:3;index:idx_bookmarks_folder_id" json:"folder_id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
}

// TableName returns the bookmarks table name.
func (Bookmark) TableName() string { return "bookmarks" }

// BeforeCreate seeds the primary key (UUID) when empty.
func (b *Bookmark) BeforeCreate(tx *gorm.DB) error {
	if b.ID == "" {
		b.ID = uuid.NewString()
	}
	return nil
}

// init registers both models with the database package so AutoMigrate
// picks them up. Idempotent.
func init() {
	database.RegisterModels(&BookmarkFolder{}, &Bookmark{})
}
