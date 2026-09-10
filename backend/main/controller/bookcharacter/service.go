// Package bookcharacter — service.go is the business-logic layer for the
// BookCharacter aggregate. Like chapters and arcs, it depends on a
// BookAuthorResolver to enforce that only the book's author can mutate
// characters. Photo upload/delete is backed by the shared storage.Client
// (Cloudinary) with a deterministic public ID per character so re-upload
// overwrites the previous asset (no orphaned files).
//
// To avoid a bookcharacter → book import (which would couple two controller
// packages), BookAuthorResolver is a slim interface the wiring layer
// implements over book.Repository.
package bookcharacter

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

// BookAuthorResolver returns the author ID for the given book. Slim
// interface implemented by the wiring layer over book.Repository.FindByID.
type BookAuthorResolver interface {
        BookAuthorID(ctx context.Context, bookID string) (string, error)
}

// Service is the book-character business-logic layer.
type Service struct {
        repo    Repository
        books   BookAuthorResolver
        storage *storage.Client // optional (nil = photo uploads return 503)
        logger  *zap.Logger
}

// NewService wires the service. books (the BookAuthorResolver) is REQUIRED —
// without it every mutation is rejected with utils.ErrForbidden (fail-safe).
func NewService(repo Repository, books BookAuthorResolver, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, books: books, logger: log}
}

// SetStorage wires the Cloudinary client for character photo uploads.
func (s *Service) SetStorage(c *storage.Client) *Service {
        s.storage = c
        return s
}

// Create inserts a new character into the book identified by req.BookID.
// Authorisation: requesterID must equal the book's author.
func (s *Service) Create(ctx context.Context, authorID string, req dto.CreateBookCharacterRequest) (dto.BookCharacterResponse, error) {
        if authorID == "" {
                return dto.BookCharacterResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, req.BookID, authorID); err != nil {
                return dto.BookCharacterResponse{}, err
        }
        name := strings.TrimSpace(req.Name)
        if name == "" {
                return dto.BookCharacterResponse{}, utils.New(http.StatusBadRequest, "name is required")
        }
        dup, err := s.repo.ExistsByNameInBook(ctx, req.BookID, name, "")
        if err != nil {
                return dto.BookCharacterResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate name check")
        }
        if dup {
                return dto.BookCharacterResponse{}, utils.New(http.StatusConflict, "this book already has a character with this name")
        }
        c := &BookCharacter{
                BookID:          req.BookID,
                Name:            name,
                Description:     req.Description,
                Role:            strings.TrimSpace(req.Role),
                MoralAlignment:  strings.TrimSpace(req.MoralAlignment),
        }
        if err := s.repo.Create(ctx, c); err != nil {
                return dto.BookCharacterResponse{}, err
        }
        return c.ToDTO(), nil
}

// GetByID loads a character by id. Visibility is governed by the parent
// book's IsPublic flag — the handler / book service is expected to gate
// public access. Here we return the character to anyone who knows the id.
func (s *Service) GetByID(ctx context.Context, requesterID, id string) (dto.BookCharacterResponse, error) {
        c, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookCharacterResponse{}, err
        }
        return c.ToDTO(), nil
}

// ListByBook returns all characters in bookID.
func (s *Service) ListByBook(ctx context.Context, requesterID, bookID string) ([]dto.BookCharacterResponse, error) {
        chars, err := s.repo.FindByBookID(ctx, bookID)
        if err != nil {
                return nil, err
        }
        out := make([]dto.BookCharacterResponse, 0, len(chars))
        for i := range chars {
                out = append(out, chars[i].ToDTO())
        }
        return out, nil
}

// Update applies a partial update to a character. Authorisation enforced.
func (s *Service) Update(ctx context.Context, authorID, id string, req dto.UpdateBookCharacterRequest) (dto.BookCharacterResponse, error) {
        c, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookCharacterResponse{}, err
        }
        if err := s.checkAuthor(ctx, c.BookID, authorID); err != nil {
                return dto.BookCharacterResponse{}, err
        }
        if req.Name != nil {
                newName := strings.TrimSpace(*req.Name)
                if newName == "" {
                        return dto.BookCharacterResponse{}, utils.New(http.StatusBadRequest, "name cannot be empty")
                }
                if newName != c.Name {
                        dup, err := s.repo.ExistsByNameInBook(ctx, c.BookID, newName, c.ID)
                        if err != nil {
                                return dto.BookCharacterResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate name check")
                        }
                        if dup {
                                return dto.BookCharacterResponse{}, utils.New(http.StatusConflict, "this book already has a character with this name")
                        }
                }
                c.Name = newName
        }
        if req.Description != nil {
                c.Description = *req.Description
        }
        if req.Role != nil {
                c.Role = strings.TrimSpace(*req.Role)
        }
        if req.MoralAlignment != nil {
                c.MoralAlignment = strings.TrimSpace(*req.MoralAlignment)
        }
        if err := s.repo.Update(ctx, c); err != nil {
                return dto.BookCharacterResponse{}, err
        }
        return c.ToDTO(), nil
}

// Delete soft-deletes a character. When the character has a photo, it is
// also deleted from Cloudinary (best-effort). Authorisation enforced.
func (s *Service) Delete(ctx context.Context, authorID, id string) error {
        c, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, c.BookID, authorID); err != nil {
                return err
        }
        // Best-effort: delete the photo from Cloudinary before soft-deleting the row.
        if c.PhotoURL != "" && s.storage != nil && s.storage.Enabled() {
                if err := s.storage.Delete(ctx, storage.CharacterPhotoPublicID(c.ID)); err != nil {
                        s.logger.Warn("delete character photo from cloudinary failed",
                                zap.String("id", c.ID), zap.Error(err))
                }
        }
        return s.repo.Delete(ctx, id)
}

// UploadPhoto uploads a photo for the given character to Cloudinary and
// updates the character's PhotoURL. Only the book's author may upload.
// The old photo (if any) is overwritten in Cloudinary (deterministic public ID).
func (s *Service) UploadPhoto(ctx context.Context, authorID, characterID string, reader io.Reader) (dto.BookCharacterResponse, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return dto.BookCharacterResponse{}, utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        c, err := s.repo.FindByID(ctx, characterID)
        if err != nil {
                return dto.BookCharacterResponse{}, err
        }
        if err := s.checkAuthor(ctx, c.BookID, authorID); err != nil {
                return dto.BookCharacterResponse{}, err
        }
        url, err := s.storage.Upload(ctx, reader, storage.CharacterPhotoPublicID(c.ID))
        if err != nil {
                return dto.BookCharacterResponse{}, utils.Wrap(err, http.StatusInternalServerError, "photo upload failed")
        }
        c.PhotoURL = url
        if err := s.repo.Update(ctx, c); err != nil {
                return dto.BookCharacterResponse{}, err
        }
        return c.ToDTO(), nil
}

// DeletePhoto removes the character's photo from Cloudinary and clears
// PhotoURL. Only the book's author may delete the photo. Idempotent —
// calling when no photo is set is a no-op.
func (s *Service) DeletePhoto(ctx context.Context, authorID, characterID string) error {
        if s.storage == nil || !s.storage.Enabled() {
                return utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        c, err := s.repo.FindByID(ctx, characterID)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, c.BookID, authorID); err != nil {
                return err
        }
        if c.PhotoURL == "" {
                return nil
        }
        if err := s.storage.Delete(ctx, storage.CharacterPhotoPublicID(c.ID)); err != nil {
                s.logger.Warn("delete character photo from cloudinary failed",
                        zap.String("id", c.ID), zap.Error(err))
        }
        c.PhotoURL = ""
        return s.repo.Update(ctx, c)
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

// bookAuthorID returns the book's author via the resolver. Fail-safe
// (ErrForbidden) when no resolver is wired.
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
