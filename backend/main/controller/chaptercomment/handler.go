// Package chaptercomment — handler.go is the HTTP adapter for chapter comments.
//
// Routes:
//
//	POST   /chapters/:id/comments            chaptercomment.Handler.Create     (auth)
//	GET    /chapters/:id/comments            chaptercomment.Handler.ListByChapter (public, paginated)
//	DELETE /chapters/:id/comments/:commentId chaptercomment.Handler.Delete    (auth, owner only)
package chaptercomment

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for chapter comments.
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

// createRequest is the body of POST /chapters/:id/comments.
type createRequest struct {
	Content  string  `json:"content" binding:"required,min=1,max=2000"`
	ParentID *string `json:"parent_id,omitempty"`
}

// Create handles POST /chapters/:id/comments. Requires auth.
func (h *Handler) Create(c *gin.Context) {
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
	var req createRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
		return
	}
	comment, err := h.svc.CreateComment(c.Request.Context(), userID, chapterID, req.Content, req.ParentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.Created(c, comment)
}

// ListByChapter handles GET /chapters/:id/comments. Public, paginated.
func (h *Handler) ListByChapter(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	page, pageSize := parsePaging(c)
	comments, total, err := h.svc.ListByChapter(c.Request.Context(), chapterID, page, pageSize)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.Paginated(c, comments, total, page, pageSize)
}

// Delete handles DELETE /chapters/:id/comments/:commentId. Requires auth.
// Only the comment owner may delete their own comment.
func (h *Handler) Delete(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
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
	if err := h.svc.DeleteComment(c.Request.Context(), userID, commentID); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, map[string]bool{"deleted": true})
}

// ListReplies handles GET /chapters/:id/comments/:commentId/replies. Public, paginated.
// Replies are returned chronologically (oldest first).
func (h *Handler) ListReplies(c *gin.Context) {
	chapterID := c.Param("id")
	if chapterID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	parentID := c.Param("commentId")
	if parentID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	page, pageSize := parsePaging(c)
	comments, total, err := h.svc.ListReplies(c.Request.Context(), chapterID, parentID, page, pageSize)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.Paginated(c, comments, total, page, pageSize)
}

// parsePaging extracts page + page_size from query params.
func parsePaging(c *gin.Context) (int, int) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if pageSize < 1 {
		pageSize = 20
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return page, pageSize
}