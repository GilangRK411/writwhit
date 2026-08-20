// Package category — handler.go is the HTTP adapter for the category domain.
//
// Routes the wiring agent should register:
//
//      GET /categories           category.Handler.List
//      GET /categories/:slug     category.Handler.GetBySlug
package category

import (
        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the category domain.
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

// List handles GET /categories?active_only=true. Returns every category with
// its use_count. The active_only query param (default true) controls whether
// inactive categories are included.
func (h *Handler) List(c *gin.Context) {
        activeOnly := true
        if v := c.Query("active_only"); v == "false" || v == "0" {
                activeOnly = false
        }
        cats, err := h.svc.List(c.Request.Context(), activeOnly)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"items": cats})
}

// GetBySlug handles GET /categories/:slug. Returns the full category record.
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
