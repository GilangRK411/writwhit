// Package bookmark — handler.go is the HTTP adapter for the bookmark domain.
//
// Routes the wiring agent should register:
//
//	GET    /users/me/bookmarks/folders     bookmark.Handler.ListFolders    (auth)
//	POST   /users/me/bookmarks/folders     bookmark.Handler.CreateFolder   (auth)
//	PATCH  /users/me/bookmarks/folders/:id bookmark.Handler.RenameFolder   (auth)
//	DELETE /users/me/bookmarks/folders/:id bookmark.Handler.DeleteFolder   (auth)
//	GET    /users/me/bookmarks             bookmark.Handler.ListBookmarks  (auth, paginated, ?folder_id=)
//	POST   /books/:id/bookmark            bookmark.Handler.Bookmark        (auth)
//	DELETE /books/:id/bookmark            bookmark.Handler.Unbookmark      (auth)
//	GET    /books/:id/bookmark            bookmark.Handler.IsBookmarked    (auth)
//
// The /users/me/... family uses middleware.UserID(c) — the wiring layer must
// register these routes under the auth group so the user id is published on
// the gin context.
package bookmark

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for the bookmark domain.
type Handler struct {
	svc    *Service
	logger *zap.Logger
}

// NewHandler builds a Handler. log may be nil — falls back to logger.L.
func NewHandler(svc *Service, log *zap.Logger) *Handler {
	if log == nil {
		log = logger.L
	}
	return &Handler{svc: svc, logger: log}
}

// --- Folders ---

// ListFolders handles GET /users/me/bookmarks/folders. Requires auth.
// Returns the user's folders (default folder first) with live bookmark
// counts.
func (h *Handler) ListFolders(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	folders, err := h.svc.ListFolders(c.Request.Context(), userID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"folders": folders})
}

// CreateFolder handles POST /users/me/bookmarks/folders. Requires auth.
// Body: dto.CreateFolderRequest (name, 1-100 chars). Returns the new
// folder.
func (h *Handler) CreateFolder(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	var req dto.CreateFolderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.Wrap(err, 400, "invalid request body"))
		return
	}
	folder, err := h.svc.CreateFolder(c.Request.Context(), userID, req.Name)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"folder": folder})
}

// RenameFolder handles PATCH /users/me/bookmarks/folders/:id. Requires
// auth. Body: dto.RenameFolderRequest (name, 1-100 chars). Returns the
// updated folder. Rejects the default folder.
func (h *Handler) RenameFolder(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	folderID := c.Param("id")
	if folderID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	var req dto.RenameFolderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.Wrap(err, 400, "invalid request body"))
		return
	}
	folder, err := h.svc.RenameFolder(c.Request.Context(), userID, folderID, req.Name)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"folder": folder})
}

// DeleteFolder handles DELETE /users/me/bookmarks/folders/:id. Requires
// auth. Rejects the default folder. Bookmarks in the folder are moved to
// the default folder before deletion.
func (h *Handler) DeleteFolder(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	folderID := c.Param("id")
	if folderID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	if err := h.svc.DeleteFolder(c.Request.Context(), userID, folderID); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"deleted": true})
}

// --- Bookmarks ---

// ListBookmarks handles GET /users/me/bookmarks. Requires auth. Paginated
// via ?page= + ?page_size= (defaults 1 / 20, max 100). Optional
// ?folder_id= restricts to a single folder. Each bookmark is enriched
// with the book payload.
func (h *Handler) ListBookmarks(c *gin.Context) {
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	folderID := c.Query("folder_id")
	page, pageSize := parsePaging(c)
	items, total, err := h.svc.ListBookmarks(c.Request.Context(), userID, folderID, page, pageSize)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.Paginated(c, items, total, page, pageSize)
}

// Bookmark handles POST /books/:id/bookmark. Requires auth. Body:
// dto.BookmarkRequest (optional folder_id). Idempotent — bookmarking an
// already-bookmarked book is a success.
func (h *Handler) Bookmark(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	// Body is optional — an empty body just bookmarks into the default
	// folder. ShouldBindJSON tolerates a missing body when no fields are
	// required.
	var req dto.BookmarkRequest
	_ = c.ShouldBindJSON(&req)
	if err := h.svc.Bookmark(c.Request.Context(), userID, bookID, req.FolderID); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"bookmarked": true})
}

// Unbookmark handles DELETE /books/:id/bookmark. Requires auth. Idempotent.
func (h *Handler) Unbookmark(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	if err := h.svc.Unbookmark(c.Request.Context(), userID, bookID); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"bookmarked": false})
}

// IsBookmarked handles GET /books/:id/bookmark. Requires auth. Returns
// {"bookmarked": bool, "folder_id": string} — folder_id is "" when not
// bookmarked.
func (h *Handler) IsBookmarked(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.ErrUnauthorized)
		return
	}
	ok, folderID, err := h.svc.IsBookmarked(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"bookmarked": ok, "folder_id": folderID})
}

// parsePaging extracts page + page_size from query params. Defaults: page=1,
// page_size=20. Bounds: page>=1, 1<=page_size<=100. Invalid ints fall back
// to the defaults (no error returned — the wiring agent may surface a 400
// instead if it prefers strict validation).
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