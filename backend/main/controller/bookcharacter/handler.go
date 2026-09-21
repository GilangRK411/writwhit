// Package bookcharacter — handler.go is the HTTP adapter for the book
// character domain. Each method maps to a single route; auth context is
// read via the middleware helpers (middleware.UserID).
//
// Routes the wiring agent should register:
//
//      POST   /books/:id/characters   bookcharacter.Handler.Create       (auth)
//      GET    /books/:id/characters   bookcharacter.Handler.ListByBook
//      PATCH  /characters/:id         bookcharacter.Handler.Update       (auth)
//      DELETE /characters/:id         bookcharacter.Handler.Delete       (auth)
//      POST   /characters/:id/photo   bookcharacter.Handler.UploadPhoto  (auth)
//      DELETE /characters/:id/photo   bookcharacter.Handler.DeletePhoto  (auth)
package bookcharacter

import (
        "net/http"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/media"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the book character domain.
type Handler struct {
        svc    *Service
        logger *zap.Logger
}

// NewHandler builds a Handler. log may be nil.
func NewHandler(svc *Service, log *zap.Logger) *Handler {
        if log == nil {
                log = logger.L
        }
        return &Handler{svc: svc, logger: log}
}

// Create handles POST /books/:id/characters. Requires auth.
func (h *Handler) Create(c *gin.Context) {
        var req dto.CreateBookCharacterRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if bookID := c.Param("id"); bookID != "" {
                req.BookID = bookID
        }
        resp, err := h.svc.Create(c.Request.Context(), middleware.UserID(c), req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// ListByBook handles GET /books/:id/characters.
func (h *Handler) ListByBook(c *gin.Context) {
        bookID := c.Param("id")
        if bookID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        chars, err := h.svc.ListByBook(c.Request.Context(), middleware.UserID(c), bookID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"items": chars})
}

// Update handles PATCH /characters/:id. Requires auth.
func (h *Handler) Update(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req dto.UpdateBookCharacterRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.Update(c.Request.Context(), middleware.UserID(c), id, req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// Delete handles DELETE /characters/:id. Requires auth.
func (h *Handler) Delete(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.Delete(c.Request.Context(), middleware.UserID(c), id); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
}

// UploadPhoto handles POST /characters/:id/photo. Requires auth.
func (h *Handler) UploadPhoto(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        fh, err := c.FormFile("file")
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "missing 'file' field"))
                return
        }
        reader, _, err := media.Process(fh)
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid image"))
                return
        }
        resp, err := h.svc.UploadPhoto(c.Request.Context(), middleware.UserID(c), id, reader)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// DeletePhoto handles DELETE /characters/:id/photo. Requires auth. Removes
// the character's photo from Cloudinary and clears the photo_url field.
func (h *Handler) DeletePhoto(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.DeletePhoto(c.Request.Context(), middleware.UserID(c), id); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
}
