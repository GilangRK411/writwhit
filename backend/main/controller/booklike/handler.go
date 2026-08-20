// Package booklike — handler.go is the HTTP adapter for book likes.
//
// Routes:
//
//	POST   /books/:id/like     booklike.Handler.Like       (auth)
//	DELETE /books/:id/like     booklike.Handler.Unlike     (auth)
//	GET    /books/:id/like     booklike.Handler.HasLiked   (auth)
//	GET    /books/:id/likes    booklike.Handler.Count      (public)
package booklike

import (
	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for book likes.
type Handler struct {
	svc    *Service
	logger *zap.Logger
}

// NewHandler builds a Handler.
func NewHandler(svc *Service, log *zap.Logger) *Handler {
	if log == nil {
		log = logger.L
	}
	return &Handler{svc: svc, logger: log}
}

// Like handles POST /books/:id/like. Requires auth. Idempotent.
func (h *Handler) Like(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	created, err := h.svc.Like(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": true, "created": created})
}

// Unlike handles DELETE /books/:id/like. Requires auth. Idempotent.
func (h *Handler) Unlike(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	removed, err := h.svc.Unlike(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": false, "removed": removed})
}

// HasLiked handles GET /books/:id/like. Requires auth.
func (h *Handler) HasLiked(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	ok, err := h.svc.HasLiked(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": ok})
}

// Count handles GET /books/:id/likes. Public.
func (h *Handler) Count(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	n, err := h.svc.Count(c.Request.Context(), bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"like_count": n})
}
