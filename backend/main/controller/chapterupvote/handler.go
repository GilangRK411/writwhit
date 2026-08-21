// Package chapterupvote — handler.go is the HTTP adapter for chapter upvotes.
//
// Routes:
//
//	POST   /chapters/:id/upvote     chapterupvote.Handler.Upvote       (auth)
//	DELETE /chapters/:id/upvote     chapterupvote.Handler.RemoveUpvote     (auth)
//	GET    /chapters/:id/upvote     chapterupvote.Handler.HasUpvoted   (auth)
//	GET    /chapters/:id/upvotes    chapterupvote.Handler.CountUpvotes      (public)
package chapterupvote

import (
	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for chapter upvotes.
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

// Upvote handles POST /chapters/:id/upvote. Requires auth. Idempotent.
func (h *Handler) Upvote(c *gin.Context) {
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
	created, err := h.svc.Upvote(c.Request.Context(), userID, chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"upvoted": true, "created": created})
}

// RemoveUpvote handles DELETE /chapters/:id/upvote. Requires auth. Idempotent.
func (h *Handler) RemoveUpvote(c *gin.Context) {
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
	removed, err := h.svc.RemoveUpvote(c.Request.Context(), userID, chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"upvoted": false, "removed": removed})
}

// HasUpvoted handles GET /chapters/:id/upvote. Requires auth.
func (h *Handler) HasUpvoted(c *gin.Context) {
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
	ok, err := h.svc.HasUpvoted(c.Request.Context(), userID, chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"upvoted": ok})
}

// Count handles GET /chapters/:id/upvotes. Public.
func (h *Handler) CountUpvotes(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	n, err := h.svc.CountUpvotes(c.Request.Context(), chapterID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"upvote_count": n})
}