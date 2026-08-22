// Package paragraphcomment — handler.go is the HTTP adapter for paragraph comments.
//
// Routes:
//
//	POST   /paragraphs/:id/comments            paragraphcomment.Handler.Create     (auth)
//	GET    /paragraphs/:id/comments            paragraphcomment.Handler.ListByParagraph (public, paginated)
//	DELETE /paragraphs/:id/comments/:commentId paragraphcomment.Handler.Delete    (auth, owner only)
package paragraphcomment

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for paragraph comments.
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

// createRequest is the body of POST /paragraphs/:id/comments.
type createRequest struct {
	Content  string  `json:"content" binding:"required,min=1,max=2000"`
	ParentID *string `json:"parent_id,omitempty"`
}

// Create handles POST /paragraphs/:id/comments. Requires auth.
func (h *Handler) Create(c *gin.Context) {
	paragraphID := c.Param("id")
	if paragraphID == "" {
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
	comment, err := h.svc.CreateComment(c.Request.Context(), userID, paragraphID, req.Content, req.ParentID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.Created(c, comment)
}

// ListByParagraph handles GET /paragraphs/:id/comments. Public, paginated.
func (h *Handler) ListByParagraph(c *gin.Context) {
	paragraphID := c.Param("id")
	if paragraphID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	page, pageSize := parsePaging(c)
	comments, total, err := h.svc.ListByParagraph(c.Request.Context(), paragraphID, page, pageSize)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.Paginated(c, comments, total, page, pageSize)
}

// Delete handles DELETE /paragraphs/:id/comments/:commentId. Requires auth.
// Only the comment owner may delete their own comment.
func (h *Handler) Delete(c *gin.Context) {
	paragraphID := c.Param("id")
	if paragraphID == "" {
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

// ListReplies handles GET /paragraphs/:id/comments/:commentId/replies. Public, paginated.
// Replies are returned chronologically (oldest first).
func (h *Handler) ListReplies(c *gin.Context) {
	paragraphID := c.Param("id")
	if paragraphID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	parentID := c.Param("commentId")
	if parentID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	page, pageSize := parsePaging(c)
	comments, total, err := h.svc.ListReplies(c.Request.Context(), paragraphID, parentID, page, pageSize)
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
