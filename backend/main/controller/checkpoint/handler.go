// Package checkpoint — handler.go is the HTTP adapter for the checkpoint
// domain.
//
// Routes the wiring agent should register:
//
//      POST   /chapters/:id/checkpoints                    checkpoint.Handler.Create
//      GET    /chapters/:id/checkpoints                    checkpoint.Handler.List
//      GET    /chapters/:id/checkpoints/latest             checkpoint.Handler.GetLatest
//      GET    /chapters/:id/checkpoints/:checkpointId       checkpoint.Handler.GetByID
//      POST   /chapters/:id/checkpoints/:checkpointId/restore checkpoint.Handler.Restore
//      DELETE /chapters/:id/checkpoints/:checkpointId       checkpoint.Handler.Delete
package checkpoint

import (
        "strconv"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the checkpoint domain.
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

// Create handles POST /chapters/:id/checkpoints.
// Body is optional; if empty or missing, label defaults to "auto".
func (h *Handler) Create(c *gin.Context) {
        chapterID := c.Param("id")
        if chapterID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req struct {
                Label string `json:"label"`
        }
        _ = c.ShouldBindJSON(&req) // body is optional

        resp, err := h.svc.Create(c.Request.Context(), middleware.UserID(c), chapterID, req.Label)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// GetByID handles GET /chapters/:id/checkpoints/:checkpointId.
func (h *Handler) GetByID(c *gin.Context) {
        id := c.Param("checkpointId")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        resp, err := h.svc.GetByID(c.Request.Context(), middleware.UserID(c), id)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// GetLatest handles GET /chapters/:id/checkpoints/latest.
func (h *Handler) GetLatest(c *gin.Context) {
        chapterID := c.Param("id")
        if chapterID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        resp, err := h.svc.GetLatest(c.Request.Context(), middleware.UserID(c), chapterID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// List handles GET /chapters/:id/checkpoints.
func (h *Handler) List(c *gin.Context) {
        chapterID := c.Param("id")
        if chapterID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        label := c.Query("label")
        page, pageSize := parsePaging(c)
        items, total, err := h.svc.List(c.Request.Context(), middleware.UserID(c), chapterID, label, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, items, total, page, pageSize)
}

// Restore handles POST /chapters/:id/checkpoints/:checkpointId/restore.
func (h *Handler) Restore(c *gin.Context) {
        checkpointID := c.Param("checkpointId")
        if checkpointID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        resp, err := h.svc.Restore(c.Request.Context(), middleware.UserID(c), checkpointID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// Delete handles DELETE /chapters/:id/checkpoints/:checkpointId.
func (h *Handler) Delete(c *gin.Context) {
        id := c.Param("checkpointId")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.Delete(c.Request.Context(), middleware.UserID(c), id); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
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
        if pageSize > 50 {
                pageSize = 50
        }
        return page, pageSize
}