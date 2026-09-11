// Package commentlike — handler.go is the HTTP adapter for comment likes.
//
// A single Handler is bound to a specific commentType ("book", "chapter", or
// "paragraph") at construction time via NewHandler. This allows the router to
// wire one handler per domain while sharing the same Service + Repository.
//
// Routes (per domain, :id is the parent resource, :commentId is the comment):
//
//	POST   /books/:id/comments/:commentId/like      Handler.Toggle     (auth — toggles like/unlike)
//	GET    /books/:id/comments/:commentId/like      Handler.HasLiked  (auth — status check)
//	GET    /books/:id/comments/:commentId/likes     Handler.Count      (public — like count)
//
//	POST   /chapters/:id/comments/:commentId/like   Handler.Toggle     (auth)
//	GET    /chapters/:id/comments/:commentId/like   Handler.HasLiked   (auth)
//	GET    /chapters/:id/comments/:commentId/likes Handler.Count       (public)
//
//	POST   /paragraphs/:id/comments/:commentId/like Handler.Toggle     (auth)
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

// Toggle handles POST .../comments/:commentId/like. Requires auth.
func (h *Handler) Toggle(c *gin.Context) {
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
	liked, err := h.svc.Toggle(c.Request.Context(), h.commentType, userID, commentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"liked": liked})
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
