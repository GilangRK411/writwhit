// Package paragraph — handler.go is the HTTP adapter for the paragraph domain.
//
// Routes the wiring agent should register:
//
//      POST   /chapters/:id/paragraphs        paragraph.Handler.Create              (auth)
//      POST   /chapters/:id/paragraphs/bulk   paragraph.Handler.BulkCreate         (auth)
//      POST   /chapters/:id/paragraphs/media paragraph.Handler.CreateMedia         (auth, multipart)
//      GET    /chapters/:id/paragraphs        paragraph.Handler.ListByChapter
//      GET    /paragraphs/:id                paragraph.Handler.GetByID
//      PATCH  /paragraphs/:id                 paragraph.Handler.Update             (auth)
//      PATCH  /paragraphs/:id/media          paragraph.Handler.UpdateMedia         (auth, multipart)
//      DELETE /paragraphs/:id                 paragraph.Handler.Delete             (auth)
package paragraph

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

// Handler is the HTTP adapter for the paragraph domain.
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

// Create handles POST /chapters/:id/paragraphs. Requires auth.
func (h *Handler) Create(c *gin.Context) {
        var req dto.CreateParagraphRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if chapterID := c.Param("id"); chapterID != "" {
                req.ChapterID = chapterID
        }
        resp, err := h.svc.Create(c.Request.Context(), middleware.UserID(c), req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// BulkCreate handles POST /chapters/:id/paragraphs/bulk. Requires
// auth. Body: {"paragraphs": [<CreateParagraphRequest>, ...]}. The
// ChapterID field on each item is overwritten by the path param.
func (h *Handler) BulkCreate(c *gin.Context) {
        chapterID := c.Param("id")
        if chapterID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var body struct {
                Paragraphs []dto.CreateParagraphRequest `json:"paragraphs" binding:"required"`
        }
        if err := c.ShouldBindJSON(&body); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.BulkCreate(c.Request.Context(), middleware.UserID(c), chapterID, body.Paragraphs)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// CreateMedia handles POST /chapters/:id/paragraphs/media. Requires auth.
// Accepts multipart/form-data with a "file" field (image) and an optional
// "order" field. Creates a new image paragraph (Type="image") and uploads the
// image to Cloudinary. Returns the created paragraph with media_url.
func (h *Handler) CreateMedia(c *gin.Context) {
        chapterID := c.Param("id")
        if chapterID == "" {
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
        order, _ := strconv.Atoi(c.PostForm("order"))
        resp, err := h.svc.CreateMediaParagraph(c.Request.Context(), middleware.UserID(c), chapterID, f, order)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// UpdateMedia handles PATCH /paragraphs/:id/media. Requires auth. Accepts
// multipart/form-data with a "file" field. Replaces the image on an existing
// image paragraph (or converts a text paragraph to an image paragraph).
func (h *Handler) UpdateMedia(c *gin.Context) {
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
        resp, err := h.svc.UpdateMedia(c.Request.Context(), middleware.UserID(c), id, f)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// GetByID handles GET /paragraphs/:id.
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

// ListByChapter handles GET /chapters/:id/paragraphs.
func (h *Handler) ListByChapter(c *gin.Context) {
        chapterID := c.Param("id")
        if chapterID == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        page, pageSize := parsePaging(c)
        paragraphs, total, err := h.svc.ListByChapter(c.Request.Context(), middleware.UserID(c), chapterID, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, paragraphs, total, page, pageSize)
}

// Update handles PATCH /paragraphs/:id. Requires auth.
func (h *Handler) Update(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req dto.UpdateParagraphRequest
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

// Delete handles DELETE /paragraphs/:id. Requires auth.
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