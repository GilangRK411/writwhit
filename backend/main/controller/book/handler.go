// Package book — handler.go is the HTTP adapter for the book domain. Each
// method maps to a single route; auth context is read via the middleware
// helpers (middleware.UserID).
//
// Routes the wiring agent should register (auth = RequireAuth):
//
//      POST   /books                       book.Handler.Create            (auth)
//      GET    /books                       book.Handler.ListPublic
//      GET    /books/search                book.Handler.Search
//      GET    /books/:id                   book.Handler.GetByID
//      GET    /users/:username/books       book.Handler.ListByAuthor      (optional auth)
//      PATCH  /books/:id                   book.Handler.Update            (auth)
//      DELETE /books/:id                   book.Handler.Delete            (auth)
//      PATCH  /books/:id/complete          book.Handler.Complete          (auth)
//      PATCH  /books/:id/adult-mode        book.Handler.AdultMode         (auth)
//
// Note: gin's radix tree requires the same path-param name at a given
// position. Since /users/:username is already used by user.GetPublicProfile,
// the ListByAuthor route must also use :username. The handler accepts the
// username via either c.Param("id") or c.Param("username") (whichever is
// non-empty) so the wiring agent has flexibility; a UserIDResolver (when
// supplied) translates the username to a user ID. When the resolver is nil,
// the handler treats the param value as already a user ID.
package book

import (
        "context"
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

// UserIDResolver translates a path-param identifier (typically a username)
// to the canonical user ID. The wiring layer supplies a concrete impl
// (typically wrapping the user.Repository); when nil, the handler treats
// the path param as already a user ID.
type UserIDResolver interface {
        ResolveUserID(ctx context.Context, identifier string) (string, error)
}

// Handler is the HTTP adapter for the book domain.
type Handler struct {
        svc    *Service
        users  UserIDResolver // optional
        logger *zap.Logger
}

// NewHandler builds a Handler. log may be nil (defaults to logger.L).
func NewHandler(svc *Service, log *zap.Logger) *Handler {
        if log == nil {
                log = logger.L
        }
        return &Handler{svc: svc, logger: log}
}

// WithUserIDResolver installs a UserIDResolver and returns h for chaining.
func (h *Handler) WithUserIDResolver(r UserIDResolver) *Handler {
        h.users = r
        return h
}

// Create handles POST /books. Requires auth.
func (h *Handler) Create(c *gin.Context) {
        var req dto.CreateBookRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        authorID := middleware.UserID(c)
        resp, err := h.svc.Create(c.Request.Context(), authorID, req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// GetByID handles GET /books/:id. Open to anonymous requests for public
// books; private books return 404 to non-authors.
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

// ListPublic handles GET /books. Optional query params:
//
//      page, page_size — pagination
//      user_id — restrict to a single author
//
func (h *Handler) ListPublic(c *gin.Context) {
        page, pageSize := parsePaging(c)
        var opts []ListOption
        if authorID := c.Query("user_id"); authorID != "" {
                opts = append(opts, WithAuthorID(authorID))
        }
        books, total, err := h.svc.ListPublic(c.Request.Context(), middleware.UserID(c), page, pageSize, opts...)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, books, total, page, pageSize)
}

// ListByAuthor handles GET /users/:username/books (or /users/:id/books).
func (h *Handler) ListByAuthor(c *gin.Context) {
        identifier := c.Param("id")
        if identifier == "" {
                identifier = c.Param("username")
        }
        if identifier == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        authorID := identifier
        if h.users != nil {
                if id, err := h.users.ResolveUserID(c.Request.Context(), identifier); err == nil {
                        authorID = id
                }
        }
        page, pageSize := parsePaging(c)
        books, total, err := h.svc.ListByAuthor(c.Request.Context(), authorID, middleware.UserID(c), page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, books, total, page, pageSize)
}

// Update handles PATCH /books/:id. Requires auth. Only the author can
// update their own book.
func (h *Handler) Update(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req dto.UpdateBookRequest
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

// Delete handles DELETE /books/:id. Requires auth.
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

// UploadCover handles POST /books/:id/cover. Requires auth. Accepts a
// multipart/form-data upload with a "file" field. Uploads the image to
// Cloudinary and returns the updated book with the new cover_url.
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

// DeleteCover handles DELETE /books/:id/cover. Requires auth. Removes the
// book's cover from Cloudinary and clears the cover_url field.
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

// Complete handles PATCH /books/:id/complete. Requires auth. Toggles
// the book's is_completed flag (false↔true). Only the author can toggle.
func (h *Handler) Complete(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        resp, err := h.svc.ToggleCompleted(c.Request.Context(), middleware.UserID(c), id)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// AdultMode handles PATCH /books/:id/adult-mode. Requires auth. The 18+
// On/Off trigger mirroring Complete: with an empty body it toggles
// adult_mode (false↔true); with {"adult_mode": true|false} it sets the
// explicit value. Only the author can change it. Returns the updated book
// so the frontend can reflect the new state without a refetch.
func (h *Handler) AdultMode(c *gin.Context) {
        id := c.Param("id")
        if id == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        var req dto.SetAdultModeRequest
        if err := c.ShouldBindJSON(&req); err == nil && req.AdultMode != nil {
                // Explicit On/Off set.
                resp, err := h.svc.SetAdultMode(c.Request.Context(), middleware.UserID(c), id, *req.AdultMode)
                if err != nil {
                        utils.Error(c, err)
                        return
                }
                utils.OK(c, resp)
                return
        }
        // Empty body (or body without adult_mode) → toggle, like Complete.
        resp, err := h.svc.ToggleAdultMode(c.Request.Context(), middleware.UserID(c), id)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// RemoveTag handles DELETE /books/:id/tags/:slug. Requires auth. Removes a
// single tag from the book. Only the author can remove tags.
func (h *Handler) RemoveTag(c *gin.Context) {
        bookID := c.Param("id")
        tagSlug := c.Param("slug")
        if bookID == "" || tagSlug == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        resp, err := h.svc.RemoveTag(c.Request.Context(), middleware.UserID(c), bookID, tagSlug)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// Search handles GET /books/search?q=<query>. Returns public books whose
func (h *Handler) Search(c *gin.Context) {
        q := c.Query("q")
        page, pageSize := parsePaging(c)
        books, total, err := h.svc.Search(c.Request.Context(), middleware.UserID(c), q, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, books, total, page, pageSize)
}

// ListByCategory handles GET /categories/:slug/books. Returns public books
func (h *Handler) ListByCategory(c *gin.Context) {
        slug := c.Param("slug")
        if slug == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        page, pageSize := parsePaging(c)
        books, total, err := h.svc.ListByCategory(c.Request.Context(), middleware.UserID(c), slug, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, books, total, page, pageSize)
}

// ListByTag handles GET /tags/:slug/books. Returns public books linked to
func (h *Handler) ListByTag(c *gin.Context) {
        slug := c.Param("slug")
        if slug == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        page, pageSize := parsePaging(c)
        books, total, err := h.svc.ListByTag(c.Request.Context(), middleware.UserID(c), slug, page, pageSize)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Paginated(c, books, total, page, pageSize)
}

// parsePaging extracts page + page_size from query params with sane defaults.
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