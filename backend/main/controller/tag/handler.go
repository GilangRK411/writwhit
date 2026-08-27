// Package tag — handler.go is the HTTP adapter for the tag domain.
//
// Routes the wiring agent should register:
//
//      GET              /tags            tag.Handler.List
//      GET              /tags/search     tag.Handler.Search
//      GET              /tags/:slug      tag.Handler.GetBySlug
//      POST  (auth)     /tags/:slug/click  tag.Handler.Click
package tag

import (
        "net/http"
        "strconv"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the tag domain.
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

// List handles GET /tags?sort=click_count|use_count|name&limit=20.
// Returns tags with their click_count + use_count. The frontend uses this to
// render a tag cloud or "popular tags" widget.
func (h *Handler) List(c *gin.Context) {
        sort := c.DefaultQuery("sort", "use_count")
        limit, _ := strconv.Atoi(c.DefaultQuery("limit", "0"))
        if limit < 0 {
                limit = 0
        }
        tags, err := h.svc.List(c.Request.Context(), sort, limit)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"items": tags})
}

// GetBySlug handles GET /tags/:slug. Returns the full tag record.
func (h *Handler) GetBySlug(c *gin.Context) {
        slug := c.Param("slug")
        if slug == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        resp, err := h.svc.GetBySlug(c.Request.Context(), slug)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// Click handles POST /tags/:slug/click. Requires auth. Increments the tag's
// click_count by 1 (raw count — no per-user dedup). The frontend calls this
// whenever a user clicks a tag in the UI.
func (h *Handler) Click(c *gin.Context) {
        slug := c.Param("slug")
        if slug == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.RecordClick(c.Request.Context(), slug); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"clicked": true})
}

// Search handles GET /tags/search?q=fan&limit=10. Returns tags whose name
// matches the query (case-insensitive), ordered by use_count DESC.
func (h *Handler) Search(c *gin.Context) {
        q := c.Query("q")
        if q == "" {
                utils.Error(c, utils.New(http.StatusBadRequest, "query param 'q' is required"))
                return
        }
        limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
        if limit < 0 {
                limit = 0
        }
        tags, err := h.svc.Search(c.Request.Context(), q, limit)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"items": tags})
}
