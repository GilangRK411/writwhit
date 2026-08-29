// Package book — repo.go implements the repository pattern for the Book
// model. The Repository interface decouples the service layer from gorm;
// gormRepository is the production implementation.
package book

import (
        "context"
        "errors"

        "github.com/writwhit/backend/main/controller/category"
        "github.com/writwhit/backend/main/controller/tag"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the Book aggregate.
type Repository interface {
        // Create inserts a new book.
        Create(ctx context.Context, book *Book) error
        // FindByID loads a book by primary key. Returns utils.ErrNotFound if
        // the book does not exist or has been soft-deleted.
        FindByID(ctx context.Context, id string) (*Book, error)
        // FindByAuthorID returns the books owned by authorID, paginated.
        FindByAuthorID(ctx context.Context, authorID string, page, pageSize int) ([]Book, int64, error)
        // List returns a page of books, optionally filtered by IsPublic and / or
        // AuthorID. When onlyPublic is true, IsPublic=false books are excluded.
        // When includeAdult is false, adult_mode books are excluded (18+ gate
        // for viewers who are not verified adults).
        List(ctx context.Context, onlyPublic bool, authorID string, includeAdult bool, page, pageSize int) ([]Book, int64, error)
        // Search returns books whose title or description matches query.
        Search(ctx context.Context, query string, onlyPublic bool, includeAdult bool, page, pageSize int) ([]Book, int64, error)
        // Update persists changes to an already-loaded book.
        Update(ctx context.Context, book *Book) error
        // Delete soft-deletes the book by id.
        Delete(ctx context.Context, id string) error
        // IncrementChapterCount atomically adjusts the chapter count by delta
        // (positive for additions, negative for deletions).
        IncrementChapterCount(ctx context.Context, id string, delta int) error
        // UpdateWordCount sets the word count column to words.
        UpdateWordCount(ctx context.Context, id string, words int) error
        // IncrementLikeCount atomically adjusts the like_count column by delta
        // (+1 on like, -1 on unlike). Clamped at 0 to prevent negative counts.
        IncrementLikeCount(ctx context.Context, id string, delta int) error
        // IncrementCommentCount atomically adjusts the comment_count column by delta.
        IncrementCommentCount(ctx context.Context, id string, delta int) error
        // AdjustRating atomically adjusts the denormalized rating_count +
        // rating_sum columns on the book. countDelta is +1 / -1 / 0 (0 on
        // re-rate); sumDelta is the score change (any integer). Both are clamped
        // at 0 via GREATEST to prevent negative counts.
        AdjustRating(ctx context.Context, id string, countDelta int, sumDelta int) error
        // CountByAuthor returns the number of books authored by userID.
        CountByAuthor(ctx context.Context, userID string) (int64, error)
        // ReplaceCategories sets the book's categories to exactly the given set.
        // Categories not in the new set are unlinked; new ones are linked.
        ReplaceCategories(ctx context.Context, bookID string, categoryIDs []string) error
        // ReplaceTags sets the book's tags to exactly the given set.
        ReplaceTags(ctx context.Context, bookID string, tagIDs []string) error
        // ListByCategory returns public books tagged with the given category
        ListByCategory(ctx context.Context, categorySlug string, includeAdult bool, page, pageSize int) ([]Book, int64, error)
        // ListByTag returns public books tagged with the given tag slug.
        ListByTag(ctx context.Context, tagSlug string, includeAdult bool, page, pageSize int) ([]Book, int64, error)
        // ExistsByTitle reports whether a book with the given title already exists
        // for the given author (case-insensitive). excludeID is the book ID to
        // exclude from the check (used during Update so the book's own title
        // doesn't count as a duplicate). Pass "" for excludeID on Create.
        ExistsByTitle(ctx context.Context, authorID, title string, excludeID string) (bool, error)
        // SetCompleted atomically sets is_completed to the given value.
        SetCompleted(ctx context.Context, id string, completed bool) error
        // SetAdultMode atomically sets adult_mode to the given value
        // (On/Off trigger for the 18+ gate, mirroring SetCompleted).
        SetAdultMode(ctx context.Context, id string, enabled bool) error
        // RemoveTag deletes the junction table row linking bookID to the tag
        // identified by tagSlug. Returns ErrNotFound if the link does not exist.
        RemoveTag(ctx context.Context, bookID, tagSlug string) error
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case
// database.GetDB() is used.
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

// Create inserts book.
func (r *gormRepository) Create(ctx context.Context, book *Book) error {
        if err := r.db.WithContext(ctx).Create(book).Error; err != nil {
                return err
        }
        return nil
}

// FindByID loads a book by id, preloading Categories + Tags + BookCharacters.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*Book, error) {
        var b Book
        if err := r.db.WithContext(ctx).Preload("Categories").Preload("Tags").Preload("BookCharacters").First(&b, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &b, nil
}

// FindByAuthorID returns books owned by authorID, paginated, newest first.
// Categories + Tags + BookCharacters are preloaded so the service can
// serialise them without extra queries.
func (r *gormRepository) FindByAuthorID(ctx context.Context, authorID string, page, pageSize int) ([]Book, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var books []Book
        var total int64
        db := r.db.WithContext(ctx).Model(&Book{}).Where("user_id = ?", authorID)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Preload("Categories").Preload("Tags").Preload("BookCharacters").Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&books).Error; err != nil {
                return nil, 0, err
        }
        return books, total, nil
}

// List returns a page of books. onlyPublic filters IsPublic=false out.
func (r *gormRepository) List(ctx context.Context, onlyPublic bool, authorID string, includeAdult bool, page, pageSize int) ([]Book, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var books []Book
        var total int64
        db := r.db.WithContext(ctx).Model(&Book{})
        if onlyPublic {
                db = db.Where("is_public = ?", true)
        }
        if authorID != "" {
                db = db.Where("user_id = ?", authorID)
        }
        db = filterAdult(db, includeAdult)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Preload("Categories").Preload("Tags").Preload("BookCharacters").Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&books).Error; err != nil {
                return nil, 0, err
        }
        return books, total, nil
}

// Search returns books whose title or description matches query (LIKE).
// Categories + Tags + BookCharacters are preloaded.
func (r *gormRepository) Search(ctx context.Context, query string, onlyPublic bool, includeAdult bool, page, pageSize int) ([]Book, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        pattern := "%" + query + "%"
        var books []Book
        var total int64
        db := r.db.WithContext(ctx).Model(&Book{}).Where("title LIKE ? OR description LIKE ?", pattern, pattern)
        if onlyPublic {
                db = db.Where("is_public = ?", true)
        }
        db = filterAdult(db, includeAdult)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Preload("Categories").Preload("Tags").Preload("BookCharacters").Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&books).Error; err != nil {
                return nil, 0, err
        }
        return books, total, nil
}

// Update persists book (full-record save).
func (r *gormRepository) Update(ctx context.Context, book *Book) error {
        return r.db.WithContext(ctx).Save(book).Error
}

// Delete soft-deletes the book by id.
func (r *gormRepository) Delete(ctx context.Context, id string) error {
        if err := r.db.WithContext(ctx).Delete(&Book{}, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return utils.ErrNotFound
                }
                return err
        }
        return nil
}

// IncrementChapterCount adjusts the chapter count column by delta atomically.
func (r *gormRepository) IncrementChapterCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                UpdateColumn("chapter_count", gorm.Expr("chapter_count + ?", delta)).Error
}

// UpdateWordCount sets the word count column to words.
func (r *gormRepository) UpdateWordCount(ctx context.Context, id string, words int) error {
        return r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                UpdateColumn("word_count", words).Error
}

// IncrementLikeCount atomically adjusts the like_count column by delta.
// Uses GREATEST(like_count + delta, 0) to prevent negative counts on edge
// cases (e.g. race between unlike + target deletion).
func (r *gormRepository) IncrementLikeCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                UpdateColumn("like_count", gorm.Expr("GREATEST(like_count + ?, 0)", delta)).Error
}

// IncrementCommentCount atomically adjusts the comment_count column by delta.
func (r *gormRepository) IncrementCommentCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                UpdateColumn("comment_count", gorm.Expr("GREATEST(comment_count + ?, 0)", delta)).Error
}

// AdjustRating atomically adjusts rating_count + rating_sum in a single
// UPDATE statement. Both columns are clamped at 0 via GREATEST.
func (r *gormRepository) AdjustRating(ctx context.Context, id string, countDelta int, sumDelta int) error {
        return r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                Updates(map[string]interface{}{
                        "rating_count": gorm.Expr("GREATEST(rating_count + ?, 0)", countDelta),
                        "rating_sum":   gorm.Expr("GREATEST(rating_sum + ?, 0)", sumDelta),
                }).Error
}

// CountByAuthor returns the number of books authored by userID.
func (r *gormRepository) CountByAuthor(ctx context.Context, userID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&Book{}).Where("user_id = ?", userID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

// ReplaceCategories sets the book's categories to exactly the given set via
// GORM's Association().Replace(). Categories already linked but not in the
// new set are unlinked; new ones are linked.
func (r *gormRepository) ReplaceCategories(ctx context.Context, bookID string, categoryIDs []string) error {
        var b Book
        if err := r.db.WithContext(ctx).First(&b, "id = ?", bookID).Error; err != nil {
                return err
        }
        var cats []category.Category
        if len(categoryIDs) > 0 {
                if err := r.db.WithContext(ctx).Where("id IN ?", categoryIDs).Find(&cats).Error; err != nil {
                        return err
                }
        }
        return r.db.WithContext(ctx).Model(&b).Association("Categories").Replace(&cats)
}

// ReplaceTags sets the book's tags to exactly the given set.
func (r *gormRepository) ReplaceTags(ctx context.Context, bookID string, tagIDs []string) error {
        var b Book
        if err := r.db.WithContext(ctx).First(&b, "id = ?", bookID).Error; err != nil {
                return err
        }
        var tags []tag.Tag
        if len(tagIDs) > 0 {
                if err := r.db.WithContext(ctx).Where("id IN ?", tagIDs).Find(&tags).Error; err != nil {
                        return err
                }
        }
        return r.db.WithContext(ctx).Model(&b).Association("Tags").Replace(&tags)
}

// ListByCategory returns public books linked to the given category slug,
func (r *gormRepository) ListByCategory(ctx context.Context, categorySlug string, includeAdult bool, page, pageSize int) ([]Book, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var books []Book
        var total int64
        db := r.db.WithContext(ctx).Model(&Book{}).
                Joins("JOIN book_pivot_categories ON book_pivot_categories.book_id = books.id").
                Joins("JOIN book_categories ON book_categories.id = book_pivot_categories.category_id").
                Where("book_categories.slug = ? AND books.is_public = ? AND book_categories.deleted_at IS NULL", categorySlug, true)
        db = filterAdult(db, includeAdult)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Preload("Categories").Preload("Tags").Preload("BookCharacters").Order("books.created_at DESC").Offset(offset).Limit(pageSize).Find(&books).Error; err != nil {
                return nil, 0, err
        }
        return books, total, nil
}

// ListByTag returns public books linked to the given tag slug, paginated.
func (r *gormRepository) ListByTag(ctx context.Context, tagSlug string, includeAdult bool, page, pageSize int) ([]Book, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var books []Book
        var total int64
        db := r.db.WithContext(ctx).Model(&Book{}).
                Joins("JOIN book_pivot_tags ON book_pivot_tags.book_id = books.id").
                Joins("JOIN book_tags ON book_tags.id = book_pivot_tags.tag_id").
                Where("book_tags.slug = ? AND books.is_public = ? AND book_tags.deleted_at IS NULL", tagSlug, true)
        db = filterAdult(db, includeAdult)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Preload("Categories").Preload("Tags").Preload("BookCharacters").Order("books.created_at DESC").Offset(offset).Limit(pageSize).Find(&books).Error; err != nil {
                return nil, 0, err
        }
        return books, total, nil
}

// ExistsByTitle reports whether a book with the given title already exists
// for the given author. The check is case-insensitive (LOWER(title) =
// LOWER(?)) so "My Book" and "my book" are treated as duplicates.
// excludeID lets Update skip the book's own row.
func (r *gormRepository) ExistsByTitle(ctx context.Context, authorID, title string, excludeID string) (bool, error) {
        if title == "" {
                return false, nil
        }
        q := r.db.WithContext(ctx).Model(&Book{}).
                Where("user_id = ? AND LOWER(title) = LOWER(?)", authorID, title)
        if excludeID != "" {
                q = q.Where("id <> ?", excludeID)
        }
        var n int64
        if err := q.Count(&n).Error; err != nil {
                return false, err
        }
        return n > 0, nil
}

// SetCompleted atomically sets is_completed to the given value.
func (r *gormRepository) SetCompleted(ctx context.Context, id string, completed bool) error {
        result := r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                UpdateColumn("is_completed", completed)
        if result.Error != nil {
                return result.Error
        }
        if result.RowsAffected == 0 {
                return utils.ErrNotFound
        }
        return nil
}

// SetAdultMode atomically sets adult_mode to the given value (On/Off
// trigger for the 18+ gate, mirroring SetCompleted).
func (r *gormRepository) SetAdultMode(ctx context.Context, id string, enabled bool) error {
        result := r.db.WithContext(ctx).Model(&Book{}).Where("id = ?", id).
                UpdateColumn("adult_mode", enabled)
        if result.Error != nil {
                return result.Error
        }
        if result.RowsAffected == 0 {
                return utils.ErrNotFound
        }
        return nil
}

// filterAdult appends the 18+ visibility clause to a book query. When
// includeAdult is false, only non-adult books remain visible.
func filterAdult(db *gorm.DB, includeAdult bool) *gorm.DB {
        if includeAdult {
                return db
        }
        return db.Where("adult_mode = ?", false)
}

// RemoveTag deletes the junction table row linking bookID to the tag
// identified by tagSlug. Returns ErrNotFound if the link does not exist.
func (r *gormRepository) RemoveTag(ctx context.Context, bookID, tagSlug string) error {
        result := r.db.WithContext(ctx).
                Table("book_pivot_tags").
                Where("book_id = ? AND tag_id = (SELECT id FROM book_tags WHERE slug = ? AND deleted_at IS NULL)", bookID, tagSlug).
                Delete(nil)
        if result.Error != nil {
                return result.Error
        }
        if result.RowsAffected == 0 {
                return utils.ErrNotFound
        }
        return nil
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