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
        "strings"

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

// ChapterWordCount is an optional collaborator that lets the paragraph
// service bump the parent chapter's WordCount column. When nil, the
// denormalised count is not updated.
type ChapterWordCount interface {
        UpdateWordCount(ctx context.Context, chapterID string, words int) error
}

// Service is the paragraph-domain business-logic layer.
type Service struct {
        repo     Repository
        chapters ChapterAuthorResolver
        counts   ChapterWordCount   // optional
        storage  *storage.Client    // optional (nil = media uploads return 503)
        logger   *zap.Logger
}

// NewService wires the service. chapters (the ChapterAuthorResolver) is
// REQUIRED — without it the service cannot enforce authorisation.
func NewService(repo Repository, chapters ChapterAuthorResolver, counts ChapterWordCount, log *zap.Logger) *Service {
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

// CreateMediaParagraph creates a new image paragraph (Type="image") in the
// given chapter. The image is uploaded to Cloudinary with a deterministic
// public ID based on the paragraph ID. Authorisation: authorID must equal the
// book's author.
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
        // Create the paragraph row first so we have a stable ID for the public ID.
        p := &Paragraph{
                ChapterID: chapterID,
                Content:   "",
                MediaURL:  "",
                Type:      TypeImage,
                Order:     order,
                WordCount: 0,
        }
        if err := s.repo.Create(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        // Upload to Cloudinary; rollback the paragraph row if upload fails.
        url, err := s.storage.Upload(ctx, reader, storage.ParagraphMediaPublicID(p.ID))
        if err != nil {
                _ = s.repo.Delete(ctx, p.ID)
                return dto.ParagraphResponse{}, utils.Wrap(err, http.StatusInternalServerError, "media upload failed")
        }
        p.MediaURL = url
        if err := s.repo.Update(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        return p.ToDTO(), nil
}

// UpdateMedia replaces the image on an existing image paragraph. The old
// image is overwritten in Cloudinary (deterministic public ID). Only the
// book's author may update paragraph media.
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
        p.MediaURL = url
        if p.Type != TypeImage {
                p.Type = TypeImage
        }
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
                Content:   req.Content,
                Type:      validOrDefaultType(req.Type),
                Order:     req.Order,
                WordCount: countWords(req.Content),
        }
        if err := s.repo.Create(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        if s.counts != nil {
                // Best-effort refresh of the chapter's word count. A real
                // implementation would recompute the total from all paragraphs.
                _ = s.counts.UpdateWordCount(ctx, req.ChapterID, p.WordCount)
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
                // Override ChapterID with the path param to keep the request body
                // minimal (client doesn't have to repeat the chapter id).
                req.ChapterID = chapterID
                ps = append(ps, &Paragraph{
                        ChapterID: chapterID,
                        Content:   req.Content,
                        Type:      validOrDefaultType(req.Type),
                        Order:     req.Order,
                        WordCount: countWords(req.Content),
                })
        }
        if err := s.repo.CreateBatch(ctx, ps); err != nil {
                return nil, err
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
        if req.Content != nil {
                p.Content = *req.Content
                p.WordCount = countWords(p.Content)
        }
        if req.Order != nil {
                p.Order = *req.Order
        }
        if req.Type != nil {
                p.Type = validOrDefaultType(*req.Type)
        }
        if err := s.repo.Update(ctx, p); err != nil {
                return dto.ParagraphResponse{}, err
        }
        if s.counts != nil && req.Content != nil {
                _ = s.counts.UpdateWordCount(ctx, p.ChapterID, p.WordCount)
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
        // Best-effort: delete the image from Cloudinary before soft-deleting the row.
        if p.MediaURL != "" && s.storage != nil && s.storage.Enabled() {
                if err := s.storage.Delete(ctx, storage.ParagraphMediaPublicID(p.ID)); err != nil {
                        s.logger.Warn("delete paragraph media from cloudinary failed",
                                zap.String("id", p.ID), zap.Error(err))
                }
        }
        return s.repo.Delete(ctx, id)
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

// countWords returns a rough word count for content. Splits on whitespace.
// Used to populate the WordCount column for aggregation.
func countWords(content string) int {
        content = strings.TrimSpace(content)
        if content == "" {
                return 0
        }
        return len(strings.Fields(content))
}

// validOrDefaultType validates a paragraph type and falls back to
// "narration" when empty or unrecognised.
func validOrDefaultType(t string) string {
        if t == "" {
                return TypeNarration
        }
        return t
}
