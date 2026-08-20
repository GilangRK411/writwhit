// Package arc — service.go is the business-logic layer for the Arc aggregate.
// Like chapter, arc depends on a BookAuthorResolver to enforce that only
// the book's author can mutate arcs.
package arc

import (
        "context"
        "errors"
        "net/http"
        "strings"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// BookAuthorResolver returns the author ID for the given book. Slim
// interface implemented by the wiring layer over book.Repository.
type BookAuthorResolver interface {
        BookAuthorID(ctx context.Context, bookID string) (string, error)
}

// Service is the arc-domain business-logic layer.
type Service struct {
        repo   Repository
        books  BookAuthorResolver
        logger *zap.Logger
}

// NewService wires the service. books is REQUIRED — without it every
// mutation is rejected with utils.ErrForbidden (fail-safe).
func NewService(repo Repository, books BookAuthorResolver, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, books: books, logger: log}
}

// Create inserts a new arc into the book identified by req.BookID.
// Authorisation: requesterID must be the book's author.
//
// Duplicate title check: a book may not have two arcs with the same title
// (case-insensitive). Returns ErrConflict on duplicate.
func (s *Service) Create(ctx context.Context, authorID string, req dto.CreateArcRequest) (dto.ArcResponse, error) {
        if authorID == "" {
                return dto.ArcResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, req.BookID, authorID); err != nil {
                return dto.ArcResponse{}, err
        }
        title := strings.TrimSpace(req.Title)
        if title == "" {
                return dto.ArcResponse{}, utils.New(http.StatusBadRequest, "title is required")
        }
        dup, err := s.repo.ExistsByTitleInBook(ctx, req.BookID, title, "")
        if err != nil {
                return dto.ArcResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate title check")
        }
        if dup {
                return dto.ArcResponse{}, utils.New(http.StatusConflict, "this book already has an arc with this title")
        }
        a := &Arc{
                BookID:      req.BookID,
                Title:       title,
                Description: req.Description,
                Color:       derefStr(req.Color),
                Order:       req.Order,
        }
        if err := s.repo.Create(ctx, a); err != nil {
                return dto.ArcResponse{}, err
        }
        return s.enrich(ctx, a), nil
}

// GetByID loads an arc by id. Visibility follows the parent book's IsPublic
// flag — the wiring layer / handler is expected to gate public access via
// the book service. Here we return the arc to anyone.
func (s *Service) GetByID(ctx context.Context, requesterID, id string) (dto.ArcResponse, error) {
        a, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.ArcResponse{}, err
        }
        return s.enrich(ctx, a), nil
}

// ListByBook returns all arcs in bookID.
func (s *Service) ListByBook(ctx context.Context, requesterID, bookID string) ([]dto.ArcResponse, error) {
        arcs, err := s.repo.FindByBookID(ctx, bookID)
        if err != nil {
                return nil, err
        }
        out := make([]dto.ArcResponse, 0, len(arcs))
        for i := range arcs {
                out = append(out, s.enrich(ctx, &arcs[i]))
        }
        return out, nil
}

// Update applies a partial update to an arc. Authorisation enforced.
func (s *Service) Update(ctx context.Context, authorID, id string, req dto.UpdateArcRequest) (dto.ArcResponse, error) {
        a, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.ArcResponse{}, err
        }
        if err := s.checkAuthor(ctx, a.BookID, authorID); err != nil {
                return dto.ArcResponse{}, err
        }
        if req.Title != nil {
                newTitle := strings.TrimSpace(*req.Title)
                if newTitle == "" {
                        return dto.ArcResponse{}, utils.New(http.StatusBadRequest, "title cannot be empty")
                }
                if newTitle != a.Title {
                        dup, err := s.repo.ExistsByTitleInBook(ctx, a.BookID, newTitle, a.ID)
                        if err != nil {
                                return dto.ArcResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate title check")
                        }
                        if dup {
                                return dto.ArcResponse{}, utils.New(http.StatusConflict, "this book already has an arc with this title")
                        }
                }
                a.Title = newTitle
        }
        if req.Description != nil {
                a.Description = *req.Description
        }
        if req.Color != nil {
                a.Color = *req.Color
        }
        if req.Order != nil {
                a.Order = *req.Order
        }
        if err := s.repo.Update(ctx, a); err != nil {
                return dto.ArcResponse{}, err
        }
        return s.enrich(ctx, a), nil
}

// Delete soft-deletes an arc. Authorisation enforced.
func (s *Service) Delete(ctx context.Context, authorID, id string) error {
        a, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, a.BookID, authorID); err != nil {
                return err
        }
        return s.repo.Delete(ctx, id)
}

// Reorder applies a batch of order updates to arcs in bookID.
func (s *Service) Reorder(ctx context.Context, authorID, bookID string, orders map[string]int) error {
        if err := s.checkAuthor(ctx, bookID, authorID); err != nil {
                return err
        }
        return s.repo.Reorder(ctx, bookID, orders)
}

// checkAuthor returns utils.ErrNotFound (to avoid leaking existence) when
// the requester is not the book's author. Fail-safe when no resolver.
func (s *Service) checkAuthor(ctx context.Context, bookID, authorID string) error {
        bookAuthorID, err := s.bookAuthorID(ctx, bookID)
        if err != nil {
                return err
        }
        if bookAuthorID != authorID {
                return utils.ErrNotFound
        }
        return nil
}

// bookAuthorID returns the book's author via the resolver.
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

// enrich returns the ArcResponse with the live ChapterCount looked up via
// the repo. We compute this on read rather than maintaining a denormalised
// column to keep the chapters → arcs relationship loose.
func (s *Service) enrich(ctx context.Context, a *Arc) dto.ArcResponse {
        resp := a.ToDTO()
        if n, err := s.repo.CountChapters(ctx, a.ID); err == nil {
                resp.ChapterCount = int(n)
        } else {
                s.logger.Warn("arc.enrich: CountChapters failed", zap.Error(err))
        }
        return resp
}

// derefStr returns *s or "" when nil. Helper for optional request fields.
func derefStr(p *string) string {
        if p == nil {
                return ""
        }
        return *p
}
