// Package follower — handler.go is the HTTP adapter for the follower domain.
//
// Routes the wiring agent should register:
//
//      POST   /users/:id/follow      follower.Handler.Follow        (auth)
//      DELETE /users/:id/follow      follower.Handler.Unfollow      (auth)
//      GET    /users/:id/follow       follower.Handler.IsFollowing   (auth)
//      GET    /users/:id/followers    follower.Handler.ListFollowers
//      GET    /users/:id/following    follower.Handler.ListFollowing
//
// Note: the same gin radix-tree constraint applies as for book routes —
// /users/:username (registered for user.GetPublicProfile) must share its
// param name with any /users/:X/... routes. The handler accepts both
// c.Param("id") and c.Param("username") (whichever is non-empty) for
// forward-compatibility.
package follower

import (
        "strconv"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the follower domain.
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

// Follow handles POST /users/:id/follow. Requires auth. Creates a follow
// relationship from the authenticated user to :id.
func (h *Handler) Follow(c *gin.Context) {
        followerID := middleware.UserID(c)
        if followerID == "" {
                utils.Error(c, utils.ErrUnauthorized)
                return
        }
        followeeID := pathUserID(c)
        if followeeID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.Follow(c.Request.Context(), followerID, followeeID); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"following": true})
}

// Unfollow handles DELETE /users/:id/follow. Requires auth.
func (h *Handler) Unfollow(c *gin.Context) {
        followerID := middleware.UserID(c)
        if followerID == "" {
                utils.Error(c, utils.ErrUnauthorized)
                return
        }
        followeeID := pathUserID(c)
        if followeeID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.Unfollow(c.Request.Context(), followerID, followeeID); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"following": false})
}

// IsFollowing handles GET /users/:id/follow. Requires auth. Returns
// {"following": bool}.
func (h *Handler) IsFollowing(c *gin.Context) {
        followerID := middleware.UserID(c)
        if followerID == "" {
                utils.Error(c, utils.ErrUnauthorized)
                return
        }
        followeeID := pathUserID(c)
        if followeeID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        ok, err := h.svc.IsFollowing(c.Request.Context(), followerID, followeeID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"following": ok})
}

// ListFollowers handles GET /users/:id/followers. Open (no auth required)
// — privacy gating (e.g. restricting a private account's follower list)
// is left to the wiring layer if needed.
func (h *Handler) ListFollowers(c *gin.Context) {
        userID := pathUserID(c)
        if userID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        page, pageSize := parsePaging(c)
        users, total, err := h.svc.ListFollowers(c.Request.Context(), middleware.UserID(c), userID, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, users, total, page, pageSize)
}

// ListFollowing handles GET /users/:id/following. Open (no auth required).
func (h *Handler) ListFollowing(c *gin.Context) {
        userID := pathUserID(c)
        if userID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        page, pageSize := parsePaging(c)
        users, total, err := h.svc.ListFollowing(c.Request.Context(), middleware.UserID(c), userID, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, users, total, page, pageSize)
}

// pathUserID returns the first non-empty of c.Param("id") or
// c.Param("username"). The wiring agent may register the route with
// either param name (gin requires the same param name at a given tree
// position; the user package uses :username for GetPublicProfile, so
// /users/:username/follow is the canonical route).
func pathUserID(c *gin.Context) string {
        if v := c.Param("id"); v != "" {
                return v
        }
        return c.Param("username")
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
