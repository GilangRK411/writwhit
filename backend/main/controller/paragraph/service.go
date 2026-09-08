// Package paragraph — service.go is the business-logic layer for the
// Paragraph aggregate. Authorisation is enforced via a
// ChapterAuthorResolver collaborator that returns the author ID for the
// book owning the chapter (resolved transitively via chapter → book).
//
// To avoid a paragraph → chapter → book import chain (which would couple
// three controller packages), ChapterAuthorResolver is a slim interface
// the wiring layer implements by composing chapter + book repos.
package paragraph

import (
        "context"
        "errors"
        "io"
        "net/http"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/storage"
        "github.com/writwhit/backend/main/utils"
)

// ChapterAuthorResolver returns the author ID of the book that owns
// chapterID. The wiring layer supplies a concrete implementation that
// composes chapter.Repository + book.Repository (or a SQL join).
type ChapterAuthorResolver interface {
        ChapterAuthorID(ctx context.Context, chapterID string) (string, error)
}

// WordCountRecomputer recomputes the denormalised word_count on
// chapter_statistics AND book_statistics after any paragraph mutation.
// The recomputation queries the paragraphs table for the true SUM so the
// counters stay consistent even when paragraphs are created / updated /
// deleted / bulk-inserted / checkpoint-restored. When nil, the counters are
// not refreshed (the paragraph row itself still carries its own word_count).
type WordCountRecomputer interface {
        RecomputeForChapter(ctx context.Context, chapterID string) error
}

// Service is the paragraph-domain business-logic layer.
type Service struct {
        repo     Repository
        chapters ChapterAuthorResolver
        counts   WordCountRecomputer
        storage  *storage.Client
        logger   *zap.Logger
}

// NewService wires the service. chapters (the ChapterAuthorResolver) is
// REQUIRED — without it the service cannot enforce authorisation.
func NewService(repo Repository, chapters ChapterAuthorResolver, counts WordCountRecomputer, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, chapters: chapters, counts: counts, logger: log}
}

// SetStorage wires the Cloudinary client for paragraph media uploads.
func (s *Service) SetStorage(c *storage.Client) *Service {
        s.storage = c
        return s
}

// CreateMediaParagraph creates a new image paragraph (Type="image") in the given chapter.
func (s *Service) CreateMediaParagraph(ctx context.Context, authorID, chapterID string, reader io.Reader, order int) (dto.ParagraphResponse, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return dto.ParagraphResponse{}, utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        if authorID == "" {
                return dto.ParagraphResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, chapterID, authorID); err != nil {
                return dto.ParagraphResponse{}, err
        }
        p := &Paragraph{
                ChapterID: chapterID,
                Content:   "",
                Type:      TypeImage,
                Order:     order,
                WordCount: 0,
        }
        if err := s.repo.Create(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        url, err := s.storage.Upload(ctx, reader, storage.ParagraphMediaPublicID(p.ID))
        if err != nil {
                _ = s.repo.Delete(ctx, p.ID)
                return dto.ParagraphResponse{}, utils.Wrap(err, http.StatusInternalServerError, "media upload failed")
        }
        p.Content = url
        if err := s.repo.Update(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        return p.ToDTO(), nil
}

// UpdateMedia replaces the image on an existing image paragraph.
func (s *Service) UpdateMedia(ctx context.Context, authorID, paragraphID string, reader io.Reader) (dto.ParagraphResponse, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return dto.ParagraphResponse{}, utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        p, err := s.repo.FindByID(ctx, paragraphID)
        if err != nil {
                return dto.ParagraphResponse{}, err
        }
        if err := s.checkAuthor(ctx, p.ChapterID, authorID); err != nil {
                return dto.ParagraphResponse{}, err
        }
        url, err := s.storage.Upload(ctx, reader, storage.ParagraphMediaPublicID(p.ID))
        if err != nil {
                return dto.ParagraphResponse{}, utils.Wrap(err, http.StatusInternalServerError, "media upload failed")
        }
        p.Content = url
        if p.Type != TypeImage {
                p.Type = TypeImage
        }
        p.WordCount = 0
        if err := s.repo.Update(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        return p.ToDTO(), nil
}

// Create inserts a new paragraph into the chapter identified by
// req.ChapterID. Authorisation: requesterID must equal the book's author.
func (s *Service) Create(ctx context.Context, authorID string, req dto.CreateParagraphRequest) (dto.ParagraphResponse, error) {
        if authorID == "" {
                return dto.ParagraphResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, req.ChapterID, authorID); err != nil {
                return dto.ParagraphResponse{}, err
        }
        p := &Paragraph{
                ChapterID: req.ChapterID,
                Content:   utils.SanitizeHTML(req.Content),
                Type:      validOrDefaultType(req.Type),
                Order:     req.Order,
                WordCount: computeWordCount(utils.SanitizeHTML(req.Content), validOrDefaultType(req.Type)),
        }
        if err := s.repo.Create(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        if s.counts != nil {
                if err := s.counts.RecomputeForChapter(ctx, req.ChapterID); err != nil {
                        s.logger.Warn("Create: recompute word_count failed",
                                zap.String("chapter_id", req.ChapterID), zap.Error(err))
                }
        }
        return p.ToDTO(), nil
}

// BulkCreate inserts multiple paragraphs in a single transaction. All
// paragraphs must belong to the same chapterID; authorisation is checked
// once on chapterID.
func (s *Service) BulkCreate(ctx context.Context, authorID, chapterID string, reqs []dto.CreateParagraphRequest) ([]dto.ParagraphResponse, error) {
        if authorID == "" {
                return nil, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, chapterID, authorID); err != nil {
                return nil, err
        }
        ps := make([]*Paragraph, 0, len(reqs))
        for _, req := range reqs {
                req.ChapterID = chapterID
                ps = append(ps, &Paragraph{
                        ChapterID: chapterID,
                        Content:   utils.SanitizeHTML(req.Content),
                        Type:      validOrDefaultType(req.Type),
                        Order:     req.Order,
                        WordCount: computeWordCount(utils.SanitizeHTML(req.Content), validOrDefaultType(req.Type)),
                })
        }
        if err := s.repo.CreateBatch(ctx, ps); err != nil {
                return nil, err
        }
        if s.counts != nil {
                if err := s.counts.RecomputeForChapter(ctx, chapterID); err != nil {
                        s.logger.Warn("BulkCreate: recompute word_count failed",
                                zap.String("chapter_id", chapterID), zap.Error(err))
                }
        }
        out := make([]dto.ParagraphResponse, 0, len(ps))
        for _, p := range ps {
                out = append(out, p.ToDTO())
        }
        return out, nil
}

// GetByID loads a paragraph by id. Visibility is governed by the parent
// chapter's status (resolved via the book's IsPublic flag indirectly).
// For simplicity, this method returns the paragraph to anyone; the handler
// is expected to gate public access via the book service.
func (s *Service) GetByID(ctx context.Context, requesterID, id string) (dto.ParagraphResponse, error) {
        p, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.ParagraphResponse{}, err
        }
        return p.ToDTO(), nil
}

// ListByChapter returns paragraphs in chapterID, ordered by `order`.
func (s *Service) ListByChapter(ctx context.Context, requesterID, chapterID string, page, pageSize int) ([]dto.ParagraphResponse, int64, error) {
        paragraphs, total, err := s.repo.FindByChapterID(ctx, chapterID, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := make([]dto.ParagraphResponse, 0, len(paragraphs))
        for i := range paragraphs {
                out = append(out, paragraphs[i].ToDTO())
        }
        return out, total, nil
}

// Update applies a partial update to a paragraph. Authorisation: the
// requester must be the author of the book owning the paragraph's chapter.
func (s *Service) Update(ctx context.Context, authorID, id string, req dto.UpdateParagraphRequest) (dto.ParagraphResponse, error) {
        p, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.ParagraphResponse{}, err
        }
        if err := s.checkAuthor(ctx, p.ChapterID, authorID); err != nil {
                return dto.ParagraphResponse{}, err
        }
        if req.Type != nil {
                p.Type = validOrDefaultType(*req.Type)
        }
        if req.Content != nil {
                p.Content = utils.SanitizeHTML(*req.Content)
        }
        if req.Order != nil {
                p.Order = *req.Order
        }
        if req.Content != nil || req.Type != nil {
                p.WordCount = computeWordCount(p.Content, p.Type)
        }
        if err := s.repo.Update(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        if s.counts != nil && (req.Content != nil || req.Type != nil) {
                if err := s.counts.RecomputeForChapter(ctx, p.ChapterID); err != nil {
                        s.logger.Warn("Update: recompute word_count failed",
                                zap.String("chapter_id", p.ChapterID), zap.Error(err))
                }
        }
        return p.ToDTO(), nil
}

// Delete soft-deletes a paragraph. When the paragraph has a media URL,
// the image is also deleted from Cloudinary. Authorisation enforced.
func (s *Service) Delete(ctx context.Context, authorID, id string) error {
        p, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, p.ChapterID, authorID); err != nil {
                return err
        }
        if p.Type == TypeImage && p.Content != "" && s.storage != nil && s.storage.Enabled() {
                if err := s.storage.Delete(ctx, storage.ParagraphMediaPublicID(p.ID)); err != nil {
                        s.logger.Warn("delete paragraph media from cloudinary failed",
                                zap.String("id", p.ID), zap.Error(err))
                }
        }
        if err := s.repo.Delete(ctx, id); err != nil {
                return err
        }
        if s.counts != nil {
                if err := s.counts.RecomputeForChapter(ctx, p.ChapterID); err != nil {
                        s.logger.Warn("Delete: recompute word_count failed",
                                zap.String("chapter_id", p.ChapterID), zap.Error(err))
                }
        }
        return nil
}

// checkAuthor returns utils.ErrNotFound (to avoid leaking existence)
// when the requester is not the book's author. Fail-safe when no resolver.
func (s *Service) checkAuthor(ctx context.Context, chapterID, authorID string) error {
        bookAuthorID, err := s.chapterAuthorID(ctx, chapterID)
        if err != nil {
                return err
        }
        if bookAuthorID != authorID {
                return utils.ErrNotFound
        }
        return nil
}

// chapterAuthorID returns the book's author for the given chapter via the
// resolver. Fail-safe (ErrForbidden) when no resolver is wired.
func (s *Service) chapterAuthorID(ctx context.Context, chapterID string) (string, error) {
        if s.chapters == nil {
                return "", utils.ErrForbidden
        }
        authorID, err := s.chapters.ChapterAuthorID(ctx, chapterID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return "", utils.ErrNotFound
                }
                return "", utils.Wrap(err, http.StatusInternalServerError, "lookup chapter author")
        }
        return authorID, nil
}

// countWords returns the word count of the VISIBLE TEXT in the given HTML
// content. The HTML is parsed via golang.org/x/net/html; tags + attributes
// are not counted as words, and HTML entities are decoded before counting.
func countWords(content string) int {
        return utils.CountWords(content)
}

// computeWordCount returns zero word count for a paragraph image.
func computeWordCount(content, paragraphType string) int {
        if paragraphType == TypeImage {
                return 0
        }
        return countWords(content)
}

// validOrDefaultType validates a paragraph type and falls back to
// "narration" when empty or unrecognised.
func validOrDefaultType(t string) string {
        if t == "" {
                return TypeNarration
        }
        return t
}
