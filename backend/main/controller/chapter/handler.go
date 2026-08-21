// Package chapter — handler.go is the HTTP adapter for the chapter domain.
//
// Routes the wiring agent should register:
//
//      POST   /books/:id/chapters              chapter.Handler.Create   (auth)
//      GET    /books/:id/chapters              chapter.Handler.ListByBook
//      POST   /books/:id/chapters/reorder      chapter.Handler.Reorder (auth)
//      GET    /chapters/:id                    chapter.Handler.GetByID
//      PATCH  /chapters/:id                    chapter.Handler.Update  (auth)
//      DELETE /chapters/:id                    chapter.Handler.Delete  (auth)
package chapter

import (
        "net/http"
        "strconv"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/storage"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// Handler is the HTTP adapter for the chapter domain.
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

// Create handles POST /books/:id/chapters. Requires auth.
func (h *Handler) Create(c *gin.Context) {
        var req dto.CreateChapterRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        // Allow the path param to override the body's book_id (more RESTful).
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

// GetByID handles GET /chapters/:id.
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

// ListByBook handles GET /books/:id/chapters. Includes drafts when
// the requester is the book's author.
func (h *Handler) ListByBook(c *gin.Context) {
        bookID := c.Param("id")
        if bookID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        page, pageSize := parsePaging(c)
        chapters, total, err := h.svc.ListByBook(c.Request.Context(), middleware.UserID(c), bookID, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, chapters, total, page, pageSize)
}

// Update handles PATCH /chapters/:id. Requires auth.
func (h *Handler) Update(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req dto.UpdateChapterRequest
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

// Delete handles DELETE /chapters/:id. Requires auth.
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

// reorderRequest is the body of POST /books/:id/chapters/reorder.
type reorderRequest struct {
        Orders map[string]int `json:"orders" binding:"required"`
}

// UploadCover handles POST /chapters/:id/cover. Requires auth. Accepts
// multipart/form-data with a "file" field. Uploads the image to Cloudinary
// and returns the updated chapter with the new cover_url.
func (h *Handler) UploadCover(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        fh, err := c.FormFile("file")
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "missing 'file' field"))
                return
        }
        if _, err := storage.ValidateImage(fh); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid image"))
                return
        }
        f, err := fh.Open()
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "open uploaded file"))
                return
        }
        defer f.Close()
        resp, err := h.svc.UploadCover(c.Request.Context(), middleware.UserID(c), id, f)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// DeleteCover handles DELETE /chapters/:id/cover. Requires auth.
func (h *Handler) DeleteCover(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        if err := h.svc.DeleteCover(c.Request.Context(), middleware.UserID(c), id); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
}

// Reorder handles POST /books/:id/chapters/reorder. Requires auth.
// Body: {"orders": {"<chapter_id>": <new_order_int>, ...}}.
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