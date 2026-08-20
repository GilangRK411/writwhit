// Package arc — handler.go is the HTTP adapter for the arc domain.
//
// Routes the wiring agent should register:
//
//      POST   /books/:id/arcs              arc.Handler.Create   (auth)
//      GET    /books/:id/arcs              arc.Handler.ListByBook
//      POST   /books/:id/arcs/reorder      arc.Handler.Reorder (auth)
//      GET    /arcs/:id                    arc.Handler.GetByID
//      PATCH  /arcs/:id                    arc.Handler.Update  (auth)
//      DELETE /arcs/:id                    arc.Handler.Delete  (auth)
package arc

import (
        "net/http"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the arc domain.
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

// Create handles POST /books/:id/arcs. Requires auth.
func (h *Handler) Create(c *gin.Context) {
        var req dto.CreateArcRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if bookID := c.Param("id"); bookID != "" {
                req.BookID = bookID
        }
        resp, err := h.svc.Create(c.Request.Context(), middleware.UserID(c), req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// GetByID handles GET /arcs/:id.
func (h *Handler) GetByID(c *gin.Context) {
        id := c.Param("id")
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

// ListByBook handles GET /books/:id/arcs.
func (h *Handler) ListByBook(c *gin.Context) {
        bookID := c.Param("id")
        if bookID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        arcs, err := h.svc.ListByBook(c.Request.Context(), middleware.UserID(c), bookID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"items": arcs})
}

// Update handles PATCH /arcs/:id. Requires auth.
func (h *Handler) Update(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req dto.UpdateArcRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.Update(c.Request.Context(), middleware.UserID(c), id, req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// Delete handles DELETE /arcs/:id. Requires auth.
func (h *Handler) Delete(c *gin.Context) {
        id := c.Param("id")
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

// reorderRequest is the body of POST /books/:id/arcs/reorder.
type reorderRequest struct {
        Orders map[string]int `json:"orders" binding:"required"`
}

// Reorder handles POST /books/:id/arcs/reorder. Requires auth.
func (h *Handler) Reorder(c *gin.Context) {
        bookID := c.Param("id")
        if bookID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req reorderRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if err := h.svc.Reorder(c.Request.Context(), middleware.UserID(c), bookID, req.Orders); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"reordered": true})
}