// Package commentlike — handler.go is the HTTP adapter for comment likes.
//
// A single Handler is bound to a specific commentType ("book", "chapter", or
// "paragraph") at construction time via NewHandler. This allows the router to
// wire one handler per domain while sharing the same Service + Repository.
//
// Routes (per domain, :id is the parent resource, :commentId is the comment):
//
//	POST   /books/:id/comments/:commentId/like      Handler.Like      (auth)
//	DELETE /books/:id/comments/:commentId/like      Handler.Unlike    (auth)
//	GET    /books/:id/comments/:commentId/like      Handler.HasLiked  (auth)
//	GET    /books/:id/comments/:commentId/likes     Handler.Count     (public)
//
//	POST   /chapters/:id/comments/:commentId/like   Handler.Like      (auth)
//	DELETE /chapters/:id/comments/:commentId/like   Handler.Unlike    (auth)
//	GET    /chapters/:id/comments/:commentId/like   Handler.HasLiked  (auth)
//	GET    /chapters/:id/comments/:commentId/likes  Handler.Count     (public)
//
//	POST   /paragraphs/:id/comments/:commentId/like Handler.Like      (auth)
//	DELETE /paragraphs/:id/comments/:commentId/like Handler.Unlike    (auth)
//	GET    /paragraphs/:id/comments/:commentId/like Handler.HasLiked  (auth)
//	GET    /paragraphs/:id/comments/:commentId/likes Handler.Count     (public)
package commentlike

import (
	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for comment likes. Each Handler is bound to a
// specific commentType at construction time.
type Handler struct {
	svc         *Service
	commentType string // "book", "chapter", or "paragraph"
	logger      *zap.Logger
}

// NewHandler builds a Handler bound to the given commentType.
func NewHandler(svc *Service, commentType string, log *zap.Logger) *Handler {
	if log == nil {
		log = logger.L
	}
	return &Handler{svc: svc, commentType: commentType, logger: log}
}

// Like handles POST .../comments/:commentId/like. Requires auth. Idempotent.
func (h *Handler) Like(c *gin.Context) {
	commentID := c.Param("commentId")
	if commentID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	created, err := h.svc.Like(c.Request.Context(), h.commentType, userID, commentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": true, "created": created})
}

// Unlike handles DELETE .../comments/:commentId/like. Requires auth. Idempotent.
func (h *Handler) Unlike(c *gin.Context) {
	commentID := c.Param("commentId")
	if commentID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	removed, err := h.svc.Unlike(c.Request.Context(), h.commentType, userID, commentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": false, "removed": removed})
}

// HasLiked handles GET .../comments/:commentId/like. Requires auth.
func (h *Handler) HasLiked(c *gin.Context) {
	commentID := c.Param("commentId")
	if commentID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	ok, err := h.svc.HasLiked(c.Request.Context(), h.commentType, userID, commentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": ok})
}

// Count handles GET .../comments/:commentId/likes. Public.
func (h *Handler) Count(c *gin.Context) {
	commentID := c.Param("commentId")
	if commentID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	n, err := h.svc.Count(c.Request.Context(), h.commentType, commentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"like_count": n})
}
