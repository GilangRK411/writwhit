// Package bookmark — service.go hosts the business logic. Bookmarks are
// scoped to a folder; the default "Reading List" folder is created lazily
// (idempotently) before any bookmark operation. Moving a bookmark between
// folders is an UPDATE on the bookmarks row (the (user_id, book_id)
// composite unique index is preserved).
//
// ListBookmarks enriches each row with the matching book payload (title,
// cover, author name, counts, ...) via an injected BookFetcher so the
// client can render a bookmark list without a second round-trip per book.
// The fetcher is wired by the router layer via SetBookRepo after both the
// bookmark service and the book repository are constructed (breaks the
// boot-order dependency).
package bookmark

import (
        "context"
        "errors"
        "net/http"
        "strings"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/event"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// DefaultFolderName is the name of the lazily-created default folder.
// Users cannot rename or delete the default folder (the repo's DeleteFolder
// rejects IsDefault=true with utils.ErrBadRequest).
const DefaultFolderName = "Reading List"

// BookFetcher returns the wire-format representation of a book. The router
// layer supplies a concrete adapter wrapping book.Repository.FindByID +
// Book.ToDTO() so this package stays free of a direct book import (the
// dependency graph stays acyclic: bookmark → nothing, router → all
// controllers).
type BookFetcher interface {
        FetchBook(ctx context.Context, bookID string) (dto.BookResponse, error)
}

// Service is the bookmark-domain business-logic layer.
type Service struct {
        repo      Repository
        bookRepo  BookFetcher    
        publisher *event.Publisher
        logger    *zap.Logger
}

// NewService wires the service with its repository + logger.
func NewService(repo Repository, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, logger: log}
}

// SetBookRepo wires the book fetcher used to enrich BookmarkResponse
// payloads. May be called after NewService (the router layer constructs the
// bookmark service before the book repo is fully wired).
func (s *Service) SetBookRepo(b BookFetcher) *Service {
        s.bookRepo = b
        return s
}

// SetEventPublisher wires the event publisher used to dispatch
// book.bookmarked / book.unbookmarked events.
func (s *Service) SetEventPublisher(p *event.Publisher) *Service {
        s.publisher = p
        return s
}

// EnsureDefaultFolder creates the user's default "Reading List" folder if
// it doesn't exist yet. Idempotent — a concurrent insert (ErrConflict) is
// resolved by re-reading. Called before any bookmark operation so callers
// can assume the default folder always exists.
func (s *Service) EnsureDefaultFolder(ctx context.Context, userID string) (*BookmarkFolder, error) {
        if userID == "" {
                return nil, utils.ErrBadRequest
        }
        // Fast path: default folder already exists.
        if f, err := s.repo.FindDefaultFolder(ctx, userID); err == nil {
                return f, nil
        } else if !errors.Is(err, utils.ErrNotFound) {
                return nil, err
        }
        // Slow path: create it. A concurrent create (race) surfaces as
        // ErrConflict from CreateFolder; we re-read in that case.
        f := &BookmarkFolder{
                UserID:    userID,
                Name:      DefaultFolderName,
                IsDefault: true,
        }
        if err := s.repo.CreateFolder(ctx, f); err != nil {
                if errors.Is(err, utils.ErrConflict) {
                        // Another request created it in the race window — re-read.
                        return s.repo.FindDefaultFolder(ctx, userID)
                }
                return nil, err
        }
        return f, nil
}

// CreateFolder creates a custom (non-default) folder. Rejects empty names.
// Returns utils.ErrConflict if the user already has a folder with the same
// name. Returns the new folder as a BookmarkFolderResponse.
func (s *Service) CreateFolder(ctx context.Context, userID, name string) (dto.BookmarkFolderResponse, error) {
        if userID == "" {
                return dto.BookmarkFolderResponse{}, utils.ErrUnauthorized
        }
        name = strings.TrimSpace(name)
        if name == "" {
                return dto.BookmarkFolderResponse{}, utils.New(http.StatusBadRequest, "folder name is required")
        }
        if len(name) > 100 {
                return dto.BookmarkFolderResponse{}, utils.New(http.StatusBadRequest, "folder name must be at most 100 characters")
        }
        f := &BookmarkFolder{
                UserID:    userID,
                Name:      name,
                IsDefault: false,
        }
        if err := s.repo.CreateFolder(ctx, f); err != nil {
                if errors.Is(err, utils.ErrConflict) {
                        return dto.BookmarkFolderResponse{}, utils.New(http.StatusConflict, "you already have a folder with this name")
                }
                return dto.BookmarkFolderResponse{}, err
        }
        return s.toFolderResponse(ctx, f), nil
}

// ListFolders returns every folder owned by userID with the live bookmark
// count for each. The default folder is always first (ordered by the repo).
// Ensures the default "Reading List" folder exists before listing so the
// user sees it on their very first visit (even before bookmarking anything).
func (s *Service) ListFolders(ctx context.Context, userID string) ([]dto.BookmarkFolderResponse, error) {
        if userID == "" {
                return nil, utils.ErrUnauthorized
        }
        // Ensure the default "Reading List" folder exists before listing.
        // This makes GET /users/me/bookmarks/folders auto-create the default
        // folder on first access (lazy initialization).
        if _, err := s.EnsureDefaultFolder(ctx, userID); err != nil {
                // Non-fatal — log and continue so the user still gets the list
                // (which may be empty if the default folder couldn't be created).
                s.logger.Warn("ListFolders: ensure default folder failed",
                        zap.String("user_id", userID), zap.Error(err))
        }
        folders, err := s.repo.ListFolders(ctx, userID)
        if err != nil {
                return nil, err
        }
        out := make([]dto.BookmarkFolderResponse, 0, len(folders))
        for i := range folders {
                out = append(out, s.toFolderResponse(ctx, &folders[i]))
        }
        return out, nil
}

// RenameFolder updates a folder's name. Rejects empty names. Rejects the
// default folder (it must keep its "Reading List" name). The (user_id, name)
// unique index may surface ErrConflict if the new name collides with another
// of the user's folders.
func (s *Service) RenameFolder(ctx context.Context, userID, folderID, name string) (dto.BookmarkFolderResponse, error) {
        if userID == "" {
                return dto.BookmarkFolderResponse{}, utils.ErrUnauthorized
        }
        if folderID == "" {
                return dto.BookmarkFolderResponse{}, utils.ErrBadRequest
        }
        name = strings.TrimSpace(name)
        if name == "" {
                return dto.BookmarkFolderResponse{}, utils.New(http.StatusBadRequest, "folder name is required")
        }
        if len(name) > 100 {
                return dto.BookmarkFolderResponse{}, utils.New(http.StatusBadRequest, "folder name must be at most 100 characters")
        }
        f, err := s.repo.FindFolderByID(ctx, folderID)
        if err != nil {
                return dto.BookmarkFolderResponse{}, err
        }
        if f.UserID != userID {
                // Don't leak existence — return NotFound rather than Forbidden.
                return dto.BookmarkFolderResponse{}, utils.ErrNotFound
        }
        if f.IsDefault {
                return dto.BookmarkFolderResponse{}, utils.New(http.StatusBadRequest, "cannot rename default folder")
        }
        f.Name = name
        if err := s.repo.UpdateFolder(ctx, f); err != nil {
                // The unique index on (user_id, name) may surface a duplicate-key
                // error on Update — translate it to a friendly conflict.
                if isDuplicateKeyErr(err) {
                        return dto.BookmarkFolderResponse{}, utils.New(http.StatusConflict, "you already have a folder with this name")
                }
                return dto.BookmarkFolderResponse{}, err
        }
        return s.toFolderResponse(ctx, f), nil
}

// DeleteFolder removes a custom folder. Rejects the default folder. Before
// deleting, the folder's bookmarks are re-parented to the default folder
// (so the user doesn't lose bookmarks when tidying up their folder list).
// Idempotent — a missing folder returns NotFound (caller can treat that as
// success if they wish).
func (s *Service) DeleteFolder(ctx context.Context, userID, folderID string) error {
        if userID == "" {
                return utils.ErrUnauthorized
        }
        if folderID == "" {
                return utils.ErrBadRequest
        }
        f, err := s.repo.FindFolderByID(ctx, folderID)
        if err != nil {
                return err
        }
        if f.UserID != userID {
                return utils.ErrNotFound
        }
        if f.IsDefault {
                return utils.New(http.StatusBadRequest, "cannot delete default folder")
        }
        // Ensure the default folder exists so we have a migration target.
        def, err := s.EnsureDefaultFolder(ctx, userID)
        if err != nil {
                return err
        }
        // Re-parent the folder's bookmarks to the default folder before
        // deleting the source folder. Best-effort: log on failure but still
        // attempt the delete so we don't leak the (now-empty-named) folder.
        if err := s.repo.MoveBookmarksToFolder(ctx, userID, folderID, def.ID); err != nil {
                s.logger.Warn("DeleteFolder: move bookmarks to default failed",
                        zap.String("from_folder_id", folderID),
                        zap.String("to_folder_id", def.ID),
                        zap.Error(err))
        }
        return s.repo.DeleteFolder(ctx, f)
}

// Bookmark creates a bookmark from userID on bookID inside folderID. When
// folderID is empty, the user's default folder is used (created lazily via
// EnsureDefaultFolder). Idempotent — an existing bookmark (ErrConflict)
// is treated as success. Returns the created/existing bookmark.
func (s *Service) Bookmark(ctx context.Context, userID, bookID, folderID string) error {
        if userID == "" {
                return utils.ErrUnauthorized
        }
        if bookID == "" {
                return utils.ErrBadRequest
        }
        // Resolve the target folder. Empty folderID = default folder (created
        // lazily). Non-empty folderID = must exist + belong to the user.
        target := folderID
        if target == "" {
                def, err := s.EnsureDefaultFolder(ctx, userID)
                if err != nil {
                        return err
                }
                target = def.ID
        } else {
                f, err := s.repo.FindFolderByID(ctx, target)
                if err != nil {
                        return err
                }
                if f.UserID != userID {
                        return utils.ErrNotFound // don't leak existence
                }
        }
        b := &Bookmark{
                UserID:   userID,
                BookID:   bookID,
                FolderID: target,
        }
        if err := s.repo.Create(ctx, b); err != nil {
                if errors.Is(err, utils.ErrConflict) {
                        // Already bookmarked — desired state achieved. Optionally we
                        // could move the existing bookmark into the requested folder,
                        // but the spec treats this as idempotent success.
                        return nil
                }
                return err
        }
        if s.publisher != nil {
                s.publisher.PublishBookBookmarked(ctx, userID, bookID, folderID)
        }
        return nil
}

// Unbookmark removes the bookmark from userID on bookID. Idempotent.
func (s *Service) Unbookmark(ctx context.Context, userID, bookID string) error {
        if userID == "" {
                return utils.ErrUnauthorized
        }
        if bookID == "" {
                return utils.ErrBadRequest
        }
        if err := s.repo.Delete(ctx, userID, bookID); err != nil {
                return err
        }
        if s.publisher != nil {
                s.publisher.PublishBookUnbookmarked(ctx, userID, bookID)
        }
        return nil
}

// IsBookmarked reports whether userID has bookmarked bookID, and if so,
// the folder_id of the containing folder. folderID is "" when not
// bookmarked. Also ensures the default "Reading List" folder exists.
func (s *Service) IsBookmarked(ctx context.Context, userID, bookID string) (bool, string, error) {
        if userID == "" {
                return false, "", utils.ErrUnauthorized
        }
        if bookID == "" {
                return false, "", utils.ErrBadRequest
        }
        // Ensure the default folder exists (lazy init on any bookmark endpoint access).
        if _, err := s.EnsureDefaultFolder(ctx, userID); err != nil {
                s.logger.Warn("IsBookmarked: ensure default folder failed",
                        zap.String("user_id", userID), zap.Error(err))
        }
        b, err := s.repo.FindByUserAndBook(ctx, userID, bookID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return false, "", nil
                }
                return false, "", err
        }
        return true, b.FolderID, nil
}

// ListBookmarks returns a page of the user's bookmarks, optionally filtered
// by folderID. Each row is enriched with the matching book payload via the
// injected BookFetcher (wired by SetBookRepo). When enrichment fails for a
// row (e.g. the book has been soft-deleted), the row is still returned with
// a zero-valued Book field — the client can decide whether to filter.
// Also ensures the default "Reading List" folder exists.
func (s *Service) ListBookmarks(ctx context.Context, userID, folderID string, page, pageSize int) ([]dto.BookmarkResponse, int64, error) {
        if userID == "" {
                return nil, 0, utils.ErrUnauthorized
        }
        // Ensure the default folder exists (lazy init on any bookmark endpoint access).
        if _, err := s.EnsureDefaultFolder(ctx, userID); err != nil {
                s.logger.Warn("ListBookmarks: ensure default folder failed",
                        zap.String("user_id", userID), zap.Error(err))
        }
        items, total, err := s.repo.ListByUser(ctx, userID, folderID, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := make([]dto.BookmarkResponse, 0, len(items))
        for i := range items {
                resp := dto.BookmarkResponse{
                        ID:        items[i].ID,
                        BookID:    items[i].BookID,
                        FolderID:  items[i].FolderID,
                        CreatedAt: items[i].CreatedAt,
                }
                if s.bookRepo != nil {
                        book, ferr := s.bookRepo.FetchBook(ctx, items[i].BookID)
                        if ferr != nil {
                                // Log and leave the Book field zero — the row is still
                                // returned so the user sees the bookmark exists even if
                                // the underlying book is gone.
                                if !errors.Is(ferr, utils.ErrNotFound) {
                                        s.logger.Warn("ListBookmarks: enrich book failed",
                                                zap.String("book_id", items[i].BookID),
                                                zap.Error(ferr))
                                }
                        } else {
                                resp.Book = book
                        }
                }
                out = append(out, resp)
        }
        return out, total, nil
}

// DeleteAllForUser removes every bookmark owned by userID (account
// deletion). Folder rows for the user are NOT removed here — the wiring
// layer's account-deletion cascade should call into the user package for
// full cleanup; this method focuses on the bookmark rows themselves.
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
        if userID == "" {
                return utils.ErrBadRequest
        }
        return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForBook removes every bookmark on bookID (book deletion).
func (s *Service) DeleteAllForBook(ctx context.Context, bookID string) error {
        if bookID == "" {
                return utils.ErrBadRequest
        }
        return s.repo.DeleteAllForBook(ctx, bookID)
}

// toFolderResponse converts a BookmarkFolder model into its wire DTO and
// attaches the live bookmark count via a COUNT(*) query. The count is
// best-effort — on error we log and return 0 so a transient DB hiccup
// doesn't fail the whole list call.
func (s *Service) toFolderResponse(ctx context.Context, f *BookmarkFolder) dto.BookmarkFolderResponse {
        resp := dto.BookmarkFolderResponse{
                ID:        f.ID,
                Name:      f.Name,
                IsDefault: f.IsDefault,
                CreatedAt: f.CreatedAt,
                UpdatedAt: f.UpdatedAt,
        }
        if n, err := s.repo.CountBookmarksInFolder(ctx, f.ID); err == nil {
                resp.BookmarkCount = int(n)
        } else {
                s.logger.Warn("toFolderResponse: count bookmarks failed",
                        zap.String("folder_id", f.ID), zap.Error(err))
        }
        return resp
}