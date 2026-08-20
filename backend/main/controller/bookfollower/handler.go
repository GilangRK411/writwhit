// Package bookfollower — handler.go is the HTTP adapter for the
// bookfollower domain.
//
// Routes the wiring agent should register:
//
//	POST   /books/:id/follow      bookfollower.Handler.Follow         (auth)
//	DELETE /books/:id/follow      bookfollower.Handler.Unfollow       (auth)
//	GET    /books/:id/follow      bookfollower.Handler.IsFollowing    (auth)
//	GET    /books/:id/followers   bookfollower.Handler.CountFollowers (public)
//
// All responses go through utils.OK / utils.Error / utils.Paginated so
// the wire envelope stays consistent (dto.Response / dto.ErrorResponse
// / dto.PaginatedResponse). Handlers never call c.JSON directly.
package bookfollower

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for the bookfollower domain.
type Handler struct {
	svc    *Service
	logger *zap.Logger
}

// NewHandler builds a Handler. log may be nil — it falls back to the
// package-level logger.L singleton.
func NewHandler(svc *Service, log *zap.Logger) *Handler {
	if log == nil {
		log = logger.L
	}
	return &Handler{svc: svc, logger: log}
}

// Follow handles POST /books/:id/follow. Requires auth. Creates a
// follow relationship from the authenticated user to book :id.
// Idempotent — re-following an already-followed book returns 200.
func (h *Handler) Follow(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	if err := h.svc.Follow(c.Request.Context(), userID, bookID); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"following": true})
}

// Unfollow handles DELETE /books/:id/follow. Requires auth. Idempotent —
// unfollowing a book the user doesn't follow returns 200.
func (h *Handler) Unfollow(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	if err := h.svc.Unfollow(c.Request.Context(), userID, bookID); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"following": false})
}

// IsFollowing handles GET /books/:id/follow. Requires auth. Returns
// {"following": bool}.
func (h *Handler) IsFollowing(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	ok, err := h.svc.IsFollowing(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"following": ok})
}

// CountFollowers handles GET /books/:id/followers. Public (no auth
// required) — a book's follower count is a public signal. Returns
// {"follower_count": int64}.
func (h *Handler) CountFollowers(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	n, err := h.svc.CountFollowers(c.Request.Context(), bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"follower_count": n})
}

// parsePaging extracts page + page_size from query params. page defaults
// to 1, page_size defaults to 20, and page_size is capped at 100 to
// protect the DB from unbounded scans. Invalid integers fall back to
// the defaults rather than erroring — the public follower-list endpoint
// should be forgiving of malformed query strings.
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
