// Package bookmark — repo.go implements the Repository interface over GORM.
//
// Two aggregates are persisted here:
//   - BookmarkFolder (bookmark_folders table) — a user-owned folder. The
//     composite unique index on (user_id, name) prevents duplicate folder
//     names per user. The default "Reading List" folder is created lazily
//     by the service via EnsureDefaultFolder.
//   - Bookmark (bookmarks table) — a (user, book) tuple scoped to a folder.
//     The composite unique index on (user_id, book_id) enforces one
//     bookmark per book per user; moving a bookmark between folders is an
//     UPDATE, not a second insert.
package bookmark

import (
	"context"
	"errors"
	"strings"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for the bookmark domain.
type Repository interface {
	// --- Folders ---

	// CreateFolder inserts a new folder. Returns utils.ErrConflict when a
	// folder with the same (user_id, name) already exists.
	CreateFolder(ctx context.Context, f *BookmarkFolder) error
	// FindFolderByID loads a folder by primary key. Returns utils.ErrNotFound
	// when the folder does not exist or has been soft-deleted.
	FindFolderByID(ctx context.Context, id string) (*BookmarkFolder, error)
	// FindDefaultFolder returns the user's default (is_default=true) folder.
	// Returns utils.ErrNotFound when no default folder exists yet (the
	// service calls EnsureDefaultFolder to create one before any bookmark
	// operation, so this should normally succeed).
	FindDefaultFolder(ctx context.Context, userID string) (*BookmarkFolder, error)
	// ListFolders returns every folder owned by userID, default folder
	// first. Not paginated — users typically have < 10 folders.
	ListFolders(ctx context.Context, userID string) ([]BookmarkFolder, error)
	// UpdateFolder persists changes (e.g. rename) to an already-loaded folder.
	UpdateFolder(ctx context.Context, f *BookmarkFolder) error
	// DeleteFolder soft-deletes the folder. Returns utils.ErrBadRequest
	// ("cannot delete default folder") when f.IsDefault is true — the
	// service is expected to have moved the folder's bookmarks to the
	// default folder before calling this.
	DeleteFolder(ctx context.Context, f *BookmarkFolder) error
	// CountBookmarksInFolder returns the number of (non-deleted) bookmarks
	// currently in folderID. Used to populate BookmarkCount on folder
	// responses without denormalizing a counter on the folder row.
	CountBookmarksInFolder(ctx context.Context, folderID string) (int64, error)
	// MoveBookmarksToFolder re-parents every bookmark belonging to userID
	// in fromFolderID over to toFolderID. Used by DeleteFolder to migrate
	// bookmarks into the default folder before the source folder is removed.
	MoveBookmarksToFolder(ctx context.Context, userID, fromFolderID, toFolderID string) error

	// --- Bookmarks ---

	// Create inserts a bookmark. Returns utils.ErrConflict when a bookmark
	// with the same (user_id, book_id) already exists; the service resolves
	// this by moving the existing bookmark into the requested folder
	// (upsert — see service.Bookmark).
	Create(ctx context.Context, b *Bookmark) error
	// Delete removes the bookmark identified by (userID, bookID). Idempotent
	// — a missing row is not an error (the desired state "not bookmarked"
	// is achieved).
	Delete(ctx context.Context, userID, bookID string) error
	// FindByUserAndBook loads the bookmark for (userID, bookID). Returns
	// utils.ErrNotFound when the user hasn't bookmarked the book.
	FindByUserAndBook(ctx context.Context, userID, bookID string) (*Bookmark, error)
	// Update persists changes (e.g. moving between folders) to an
	// already-loaded bookmark. Used by the service to relocate a bookmark
	// when a Create surfaces ErrConflict (upsert — see service.Bookmark).
	Update(ctx context.Context, b *Bookmark) error
	// ListByUser returns a page of the user's bookmarks, optionally
	// filtered by folderID (pass "" for "all folders"). Newest first.
	ListByUser(ctx context.Context, userID, folderID string, page, pageSize int) ([]Bookmark, int64, error)
	// ListByFolder returns a page of bookmarks in folderID. Newest first.
	ListByFolder(ctx context.Context, folderID string, page, pageSize int) ([]Bookmark, int64, error)
	// DeleteAllForUser removes every bookmark by userID (account deletion).
	DeleteAllForUser(ctx context.Context, userID string) error
	// DeleteAllForBook removes every bookmark on bookID (book deletion).
	DeleteAllForBook(ctx context.Context, bookID string) error
}

// gormRepository implements Repository over *gorm.DB.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a Repository. db may be nil — it falls back to
// database.GetDB().
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// --- Folders ---

// CreateFolder inserts a folder. The composite unique index on
// (user_id, name) prevents duplicates; the resulting error is translated
// to utils.ErrConflict.
func (r *gormRepository) CreateFolder(ctx context.Context, f *BookmarkFolder) error {
	if err := r.db.WithContext(ctx).Create(f).Error; err != nil {
		if isDuplicateKeyErr(err) {
			return utils.ErrConflict
		}
		return err
	}
	return nil
}

// FindFolderByID loads a folder by primary key.
func (r *gormRepository) FindFolderByID(ctx context.Context, id string) (*BookmarkFolder, error) {
	var f BookmarkFolder
	if err := r.db.WithContext(ctx).First(&f, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &f, nil
}

// FindDefaultFolder returns the user's default folder (is_default=true).
func (r *gormRepository) FindDefaultFolder(ctx context.Context, userID string) (*BookmarkFolder, error) {
	var f BookmarkFolder
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND is_default = ?", userID, true).
		First(&f).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &f, nil
}

// ListFolders returns every folder owned by userID, default folder first
// (newest created after that). Not paginated — typical users have < 10
// folders; if a power-user scenario emerges, switch to paginated.
func (r *gormRepository) ListFolders(ctx context.Context, userID string) ([]BookmarkFolder, error) {
	var folders []BookmarkFolder
	if err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("is_default DESC, created_at ASC").
		Find(&folders).Error; err != nil {
		return nil, err
	}
	return folders, nil
}

// UpdateFolder persists changes to an already-loaded folder (full-record
// save via gorm Save).
func (r *gormRepository) UpdateFolder(ctx context.Context, f *BookmarkFolder) error {
	return r.db.WithContext(ctx).Save(f).Error
}

// DeleteFolder soft-deletes the folder. Rejects default folders with
// utils.ErrBadRequest ("cannot delete default folder") so the service-layer
// guard is enforced at the persistence layer too (defense in depth).
func (r *gormRepository) DeleteFolder(ctx context.Context, f *BookmarkFolder) error {
	if f.IsDefault {
		return utils.New(400, "cannot delete default folder")
	}
	return r.db.WithContext(ctx).Delete(f).Error
}

// CountBookmarksInFolder returns the count of bookmarks currently in
// folderID. GORM's soft-delete filter excludes deleted rows automatically.
func (r *gormRepository) CountBookmarksInFolder(ctx context.Context, folderID string) (int64, error) {
	var n int64
	if err := r.db.WithContext(ctx).Model(&Bookmark{}).
		Where("folder_id = ?", folderID).Count(&n).Error; err != nil {
		return 0, err
	}
	return n, nil
}

// MoveBookmarksToFolder re-parents every bookmark in fromFolderID (owned by
// userID) to toFolderID. A single UPDATE statement — atomic, no per-row
// reads. The unique index on (user_id, book_id) is not violated because the
// (user_id, book_id) pair is unchanged (only folder_id is mutated).
func (r *gormRepository) MoveBookmarksToFolder(ctx context.Context, userID, fromFolderID, toFolderID string) error {
	return r.db.WithContext(ctx).Model(&Bookmark{}).
		Where("user_id = ? AND folder_id = ?", userID, fromFolderID).
		Update("folder_id", toFolderID).Error
}

// --- Bookmarks ---

// Create inserts a bookmark. The composite unique index on
// (user_id, book_id) prevents duplicates; the resulting error is translated
// to utils.ErrConflict.
func (r *gormRepository) Create(ctx context.Context, b *Bookmark) error {
	if err := r.db.WithContext(ctx).Create(b).Error; err != nil {
		if isDuplicateKeyErr(err) {
			return utils.ErrConflict
		}
		return err
	}
	return nil
}

// Delete removes the bookmark identified by (userID, bookID). Idempotent.
func (r *gormRepository) Delete(ctx context.Context, userID, bookID string) error {
	return r.db.WithContext(ctx).
		Where("user_id = ? AND book_id = ?", userID, bookID).
		Delete(&Bookmark{}).Error
}

// FindByUserAndBook loads the bookmark for (userID, bookID).
func (r *gormRepository) FindByUserAndBook(ctx context.Context, userID, bookID string) (*Bookmark, error) {
	var b Bookmark
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND book_id = ?", userID, bookID).
		First(&b).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &b, nil
}
// Update persists changes (e.g. a folder move) to an already-loaded
// bookmark. Full-record save (gorm Save) — callers should load the
// bookmark first (e.g. via FindByUserAndBook), then mutate the field(s)
// they want to change. The (user_id, book_id) unique index is preserved
// because those fields are not mutated on a move.
func (r *gormRepository) Update(ctx context.Context, b *Bookmark) error {
	return r.db.WithContext(ctx).Save(b).Error
}

// ListByUser returns a page of the user's bookmarks, optionally filtered by
// folderID. Newest first.
func (r *gormRepository) ListByUser(ctx context.Context, userID, folderID string, page, pageSize int) ([]Bookmark, int64, error) {
	page, pageSize = clampPaging(page, pageSize)
	q := r.db.WithContext(ctx).Model(&Bookmark{}).Where("user_id = ?", userID)
	if folderID != "" {
		q = q.Where("folder_id = ?", folderID)
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var items []Bookmark
	offset := (page - 1) * pageSize
	if err := q.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&items).Error; err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// ListByFolder returns a page of bookmarks in folderID. Newest first.
func (r *gormRepository) ListByFolder(ctx context.Context, folderID string, page, pageSize int) ([]Bookmark, int64, error) {
	page, pageSize = clampPaging(page, pageSize)
	q := r.db.WithContext(ctx).Model(&Bookmark{}).Where("folder_id = ?", folderID)
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var items []Bookmark
	offset := (page - 1) * pageSize
	if err := q.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&items).Error; err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// DeleteAllForUser removes every bookmark by userID (account deletion).
func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&Bookmark{}).Error
}

// DeleteAllForBook removes every bookmark on bookID (book deletion).
func (r *gormRepository) DeleteAllForBook(ctx context.Context, bookID string) error {
	return r.db.WithContext(ctx).Where("book_id = ?", bookID).Delete(&Bookmark{}).Error
}

// --- helpers ---

// isDuplicateKeyErr returns true if err is a unique-constraint violation.
// GORM's ErrDuplicatedKey is the canonical signal, but some drivers don't
// surface it reliably, so we also string-match against the well-known
// error fragments emitted by SQLite / MySQL / PostgreSQL.
func isDuplicateKeyErr(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return true
	}
	msg := err.Error()
	return strings.Contains(msg, "UNIQUE constraint failed") ||
		strings.Contains(msg, "Duplicate entry") ||
		strings.Contains(msg, "duplicate key value")
}

// clampPaging normalises page / pageSize to the 1..maxPageSize range.
func clampPaging(page, pageSize int) (int, int) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = defaultPageSize
	}
	if pageSize > maxPageSize {
		pageSize = maxPageSize
	}
	return page, pageSize
}

const (
	defaultPageSize = 20
	maxPageSize     = 100
)
