// Package chapterlike — handler.go is the HTTP adapter for chapter likes.
//
// Routes:
//
//	POST   /chapters/:id/like     chapterlike.Handler.Like       (auth)
//	DELETE /chapters/:id/like     chapterlike.Handler.Unlike     (auth)
//	GET    /chapters/:id/like     chapterlike.Handler.HasLiked   (auth)
//	GET    /chapters/:id/likes    chapterlike.Handler.Count      (public)
package chapterlike

import (
	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for chapter likes.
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

// Like handles POST /chapters/:id/like. Requires auth. Idempotent.
func (h *Handler) Like(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	created, err := h.svc.Like(c.Request.Context(), userID, chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": true, "created": created})
}

// Unlike handles DELETE /chapters/:id/like. Requires auth. Idempotent.
func (h *Handler) Unlike(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	removed, err := h.svc.Unlike(c.Request.Context(), userID, chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": false, "removed": removed})
}

// HasLiked handles GET /chapters/:id/like. Requires auth.
func (h *Handler) HasLiked(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	ok, err := h.svc.HasLiked(c.Request.Context(), userID, chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": ok})
}

// Count handles GET /chapters/:id/likes. Public.
func (h *Handler) Count(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	n, err := h.svc.Count(c.Request.Context(), chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"like_count": n})
}
