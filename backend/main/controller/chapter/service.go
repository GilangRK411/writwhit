// Package chapter — service.go is the business-logic layer for the Chapter
// aggregate. Authorisation is enforced via a BookAuthorResolver collaborator
// that returns the author ID for a given book; only the book's author may
// mutate chapters, and only they see drafts in ListByBook.
//
// To avoid a chapter → book import (which would couple two controller
// packages), BookAuthorResolver is a slim interface the wiring layer
// implements over book.Repository.
package chapter

import (
        "context"
        "errors"
        "io"
        "net/http"
        "strings"
        "time"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/modules/chapterstatistics"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/storage"
        "github.com/writwhit/backend/main/utils"
)

// BookAuthorResolver returns the author ID for the given book. Used by the
// chapter service to enforce authorisation without depending on the book
// package. The wiring layer supplies a concrete implementation backed by
// book.Repository.FindByID.
type BookAuthorResolver interface {
        BookAuthorID(ctx context.Context, bookID string) (string, error)
}

// BookChapterCount is an optional collaborator that lets the chapter service
// bump the parent book's ChapterCount column on create / delete. When nil,
// the denormalised count on the book is not updated (callers must refresh
// it out of band).
type BookChapterCount interface {
        IncrementChapterCount(ctx context.Context, bookID string, delta int) error
}

// StatisticsFetcher reads the denormalised engagement counters for a chapter
// (or a batch of chapters) from the chapter_statistics table.
type StatisticsFetcher interface {
        GetByChapterID(ctx context.Context, chapterID string) (*chapterstatistics.ChapterStatistics, error)
        GetByChapterIDs(ctx context.Context, chapterIDs []string) (map[string]*chapterstatistics.ChapterStatistics, error)
}

// Service is the chapter-domain business-logic layer.
type Service struct {
        repo     Repository
        books    BookAuthorResolver
        counts   BookChapterCount // optional
        logger   *zap.Logger
        likeSvc ChapterLikeCleaner
        storage *storage.Client
        stats StatisticsFetcher
}

// ChapterLikeCleaner is the minimal interface chapter.Service needs from
// chapterlike.Service for cascade cleanup on chapter deletion.
type ChapterLikeCleaner interface {
        DeleteAllForChapter(ctx context.Context, chapterID string) error
}

// SetLikeService wires the chapter like service for cascade cleanup on chapter deletion.
func (s *Service) SetLikeService(lc ChapterLikeCleaner) *Service {
        s.likeSvc = lc
        return s
}

// SetStorage wires the Cloudinary client for chapter cover uploads.
func (s *Service) SetStorage(c *storage.Client) *Service {
        s.storage = c
        return s
}

// SetStatisticsFetcher wires the chapter-statistics fetcher used to populate
// ChapterResponse.UpvoteCount from the chapter_statistics table.
func (s *Service) SetStatisticsFetcher(sf StatisticsFetcher) *Service {
        s.stats = sf
        return s
}

// UploadCover uploads a cover image for the given chapter to Cloudinary and
// updates the chapter's CoverURL. Only the book's author may upload a cover.
func (s *Service) UploadCover(ctx context.Context, authorID, chapterID string, reader io.Reader) (dto.ChapterResponse, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return dto.ChapterResponse{}, utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        ch, err := s.repo.FindByID(ctx, chapterID)
        if err != nil {
                return dto.ChapterResponse{}, err
        }
        if err := s.checkAuthor(ctx, ch.BookID, authorID); err != nil {
                return dto.ChapterResponse{}, err
        }
        url, err := s.storage.Upload(ctx, reader, "chapter-covers/"+chapterID)
        if err != nil {
                return dto.ChapterResponse{}, utils.Wrap(err, http.StatusInternalServerError, "cover upload failed")
        }
        ch.CoverURL = url
        if err := s.repo.Update(ctx, ch); err != nil {
                return dto.ChapterResponse{}, err
        }
        return ch.ToDTO(), nil
}

// DeleteCover removes the chapter's cover from Cloudinary and clears CoverURL.
func (s *Service) DeleteCover(ctx context.Context, authorID, chapterID string) error {
        if s.storage == nil || !s.storage.Enabled() {
                return utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        ch, err := s.repo.FindByID(ctx, chapterID)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, ch.BookID, authorID); err != nil {
                return err
        }
        if ch.CoverURL == "" {
                return nil
        }
        if err := s.storage.Delete(ctx, "chapter-covers/"+chapterID); err != nil {
                s.logger.Warn("delete chapter cover from cloudinary failed", zap.Error(err))
        }
        ch.CoverURL = ""
        return s.repo.Update(ctx, ch)
}

// NewService wires the service with its collaborators. books (the
// BookAuthorResolver) is REQUIRED — without it the service cannot enforce
// authorisation and will reject every mutation with utils.ErrForbidden.
// counts is optional.
func NewService(repo Repository, books BookAuthorResolver, counts BookChapterCount, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, books: books, counts: counts, logger: log}
}

// Create inserts a new chapter into the book identified by req.BookID.
// Authorisation: requesterID must equal the book's author. On success the
// parent book's ChapterCount column is incremented (when a counts
// collaborator is wired in).
//
// Duplicate title check: a book may not have two chapters with the same
// title (case-insensitive). Returns ErrConflict on duplicate.
func (s *Service) Create(ctx context.Context, authorID string, req dto.CreateChapterRequest) (dto.ChapterResponse, error) {
        if authorID == "" {
                return dto.ChapterResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, req.BookID, authorID); err != nil {
                return dto.ChapterResponse{}, err
        }
        title := strings.TrimSpace(req.Title)
        if title == "" {
                return dto.ChapterResponse{}, utils.New(http.StatusBadRequest, "title is required")
        }
        dup, err := s.repo.ExistsByTitleInBook(ctx, req.BookID, title, "")
        if err != nil {
                return dto.ChapterResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate title check")
        }
        if dup {
                return dto.ChapterResponse{}, utils.New(http.StatusConflict, "this book already has a chapter with this title")
        }
        ch := &Chapter{
                BookID:  req.BookID,
                Title:   title,
                Summary: req.Summary,
                ArcID:   req.ArcID,
                Order:   req.Order,
                Status:  StatusDraft,
        }
        if err := s.repo.Create(ctx, ch); err != nil {
                return dto.ChapterResponse{}, err
        }
        if s.counts != nil {
                if err := s.counts.IncrementChapterCount(ctx, req.BookID, 1); err != nil {
                        s.logger.Warn("chapter.Create: failed to bump book chapter count", zap.Error(err))
                }
        }
        return ch.ToDTO(), nil
}

// GetByID loads a chapter by id. Visibility follows the parent book's
// IsPublic flag (resolved via the book resolver): if the requester is the
// author, drafts are visible; otherwise only published chapters are
// returned to non-authors, and any chapter in a private book returns 404.
func (s *Service) GetByID(ctx context.Context, requesterID, id string) (dto.ChapterResponse, error) {
        ch, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.ChapterResponse{}, err
        }
        authorID, err := s.bookAuthorID(ctx, ch.BookID)
        if err != nil {
                return dto.ChapterResponse{}, err
        }
        if authorID != requesterID {
                // Non-author: only published chapters in books they can read.
                // The book resolver doesn't expose IsPublic, so we conservatively
                // require the chapter to be published AND the requester to be
                // allowed (handled at the handler layer via the book service).
                if ch.Status != StatusPublished {
                        return dto.ChapterResponse{}, utils.ErrNotFound
                }
        }
        resp := ch.ToDTO()
        s.mergeChapterStats(ctx, &resp, ch.ID)
        return resp, nil
}

// mergeChapterStats populates resp.UpvoteCount from chapter_statistics when
// a StatisticsFetcher is wired.
func (s *Service) mergeChapterStats(ctx context.Context, resp *dto.ChapterResponse, chapterID string) {
        if s.stats == nil || resp == nil || chapterID == "" {
                return
        }
        st, err := s.stats.GetByChapterID(ctx, chapterID)
        if err != nil {
                if !errors.Is(err, utils.ErrNotFound) {
                        s.logger.Warn("chapter.mergeChapterStats: stats lookup failed",
                                zap.String("chapter_id", chapterID), zap.Error(err))
                }
                return
        }
        mergeStats(resp, st)
}

// ListByBook returns chapters in bookID. When requesterID is the book's
// author, drafts are included; otherwise only published chapters are
// returned. Non-authors requesting chapters in a private book receive an
// empty list (the handler should additionally check the book's IsPublic
// flag via the book service to return 404 instead).
func (s *Service) ListByBook(ctx context.Context, requesterID, bookID string, page, pageSize int) ([]dto.ChapterResponse, int64, error) {
        authorID, err := s.bookAuthorID(ctx, bookID)
        if err != nil {
                return nil, 0, err
        }
        includeDrafts := authorID == requesterID
        chapters, total, err := s.repo.FindByBookID(ctx, bookID, includeDrafts, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := make([]dto.ChapterResponse, 0, len(chapters))
        var statsMap map[string]*chapterstatistics.ChapterStatistics
        if s.stats != nil && len(chapters) > 0 {
                ids := make([]string, 0, len(chapters))
                for i := range chapters {
                        ids = append(ids, chapters[i].ID)
                }
                if sm, err := s.stats.GetByChapterIDs(ctx, ids); err == nil {
                        statsMap = sm
                } else {
                        s.logger.Warn("chapter.ListByBook: stats batch lookup failed",
                                zap.String("book_id", bookID), zap.Error(err))
                }
        }
        for i := range chapters {
                resp := chapters[i].ToDTO()
                if statsMap != nil {
                        if st, ok := statsMap[chapters[i].ID]; ok && st != nil {
                                mergeStats(&resp, st)
                        }
                }
                out = append(out, resp)
        }
        return out, total, nil
}

// Update applies a partial update to a chapter owned (transitively) by
// authorID. Authorisation: authorID must be the parent book's author.
// When Status is set to "published" and the chapter was previously a draft,
// PublishedAt is stamped with the current time.
func (s *Service) Update(ctx context.Context, authorID, id string, req dto.UpdateChapterRequest) (dto.ChapterResponse, error) {
        ch, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.ChapterResponse{}, err
        }
        if err := s.checkAuthor(ctx, ch.BookID, authorID); err != nil {
                return dto.ChapterResponse{}, err
        }
        if req.Title != nil {
                newTitle := strings.TrimSpace(*req.Title)
                if newTitle == "" {
                        return dto.ChapterResponse{}, utils.New(http.StatusBadRequest, "title cannot be empty")
                }
                if newTitle != ch.Title {
                        dup, err := s.repo.ExistsByTitleInBook(ctx, ch.BookID, newTitle, ch.ID)
                        if err != nil {
                                return dto.ChapterResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate title check")
                        }
                        if dup {
                                return dto.ChapterResponse{}, utils.New(http.StatusConflict, "this book already has a chapter with this title")
                        }
                }
                ch.Title = newTitle
        }
        if req.Summary != nil {
                ch.Summary = *req.Summary
        }
        if req.Order != nil {
                ch.Order = *req.Order
        }
        if req.ArcID != nil {
                ch.ArcID = req.ArcID
        }
        if req.Status != nil {
                newStatus := *req.Status
                if !validStatus(newStatus) {
                        return dto.ChapterResponse{}, utils.New(http.StatusBadRequest, "invalid status")
                }
                // Stamp PublishedAt when transitioning to published.
                if newStatus == StatusPublished && ch.Status != StatusPublished {
                        now := time.Now().UTC()
                        ch.PublishedAt = &now
                }
                ch.Status = newStatus
        }
        if err := s.repo.Update(ctx, ch); err != nil {
                return dto.ChapterResponse{}, err
        }
        return ch.ToDTO(), nil
}

// Delete soft-deletes a chapter owned (transitively) by authorID. Likes on
// the chapter are also deleted (cascade cleanup).
func (s *Service) Delete(ctx context.Context, authorID, id string) error {
        ch, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, ch.BookID, authorID); err != nil {
                return err
        }
        // Cascade-delete likes on this chapter (best-effort).
        if s.likeSvc != nil {
                if err := s.likeSvc.DeleteAllForChapter(ctx, id); err != nil {
                        s.logger.Warn("chapter.Delete: delete likes failed", zap.String("id", id), zap.Error(err))
                }
        }
        if err := s.repo.Delete(ctx, id); err != nil {
                return err
        }
        if s.counts != nil {
                if err := s.counts.IncrementChapterCount(ctx, ch.BookID, -1); err != nil {
                        s.logger.Warn("chapter.Delete: failed to decrement book chapter count", zap.Error(err))
                }
        }
        return nil
}

// Reorder applies a batch of order updates to chapters in bookID. Only
// chapters belonging to bookID are affected. Authorisation: requesterID
// must be the book's author.
func (s *Service) Reorder(ctx context.Context, authorID, bookID string, orders map[string]int) error {
        if err := s.checkAuthor(ctx, bookID, authorID); err != nil {
                return err
        }
        return s.repo.Reorder(ctx, bookID, orders)
}

// checkAuthor returns utils.ErrForbidden (masquerading as NotFound to
// avoid leaking existence) when the book's author doesn't match authorID.
// When the BookAuthorResolver is nil (wiring layer didn't supply one) we
// fail safe and reject the mutation.
func (s *Service) checkAuthor(ctx context.Context, bookID, authorID string) error {
        bookAuthorID, err := s.bookAuthorID(ctx, bookID)
        if err != nil {
                return err
        }
        if bookAuthorID != authorID {
                // Don't leak existence — return NotFound rather than Forbidden.
                return utils.ErrNotFound
        }
        return nil
}

// bookAuthorID returns the author of bookID via the resolver. Returns
// utils.ErrForbidden when no resolver is wired (fail-safe).
func (s *Service) bookAuthorID(ctx context.Context, bookID string) (string, error) {
        if s.books == nil {
                return "", utils.ErrForbidden
        }
        authorID, err := s.books.BookAuthorID(ctx, bookID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return "", utils.ErrNotFound
                }
                return "", utils.Wrap(err, http.StatusInternalServerError, "lookup book author")
        }
        return authorID, nil
}

// validStatus reports whether s is a recognised chapter status.
func validStatus(s string) bool {
        switch s {
        case StatusDraft, StatusPublished, StatusArchived:
                return true
        }
        return false
}

// mergeStats applies the derived counters from a ChapterStatistics row to
// a ChapterResponse.
func mergeStats(resp *dto.ChapterResponse, st *chapterstatistics.ChapterStatistics) {
        if resp == nil || st == nil {
                return
        }
        resp.UpvoteCount = int(st.UpvoteCount)
        resp.WordCount = int(st.WordCount)
}
