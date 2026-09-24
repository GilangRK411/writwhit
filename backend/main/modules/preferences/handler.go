// Package preferences — handler.go: HTTP adapter for preference management
// + the "Top Picks For You" recommendation endpoint.
//
// Routes (auth-gated — requires logged-in user):
//
//	POST   /api/v1/users/me/preferences              — upsert (set/replace all)
//	GET    /api/v1/users/me/preferences              — list current
//	DELETE /api/v1/users/me/preferences              — clear all
//	GET    /api/v1/books/for-you?limit=20            — personalized recommendations
package preferences

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// SetPreferences handles POST /users/me/preferences.
func (h *Handler) SetPreferences(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "preferences service not configured"))
		return
	}
	var req SetPreferencesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
		return
	}
	if err := h.svc.SetPreferences(c.Request.Context(), middleware.UserID(c), req); err != nil {
		utils.Error(c, err)
		return
	}
	resp, err := h.svc.GetPreferences(c.Request.Context(), middleware.UserID(c))
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, resp)
}

// GetPreferences handles GET /users/me/preferences.
func (h *Handler) GetPreferences(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "preferences service not configured"))
		return
	}
	resp, err := h.svc.GetPreferences(c.Request.Context(), middleware.UserID(c))
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, resp)
}

// ClearPreferences handles DELETE /users/me/preferences.
func (h *Handler) ClearPreferences(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "preferences service not configured"))
		return
	}
	if err := h.svc.ClearPreferences(c.Request.Context(), middleware.UserID(c)); err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"cleared": true})
}

// ListForYou handles GET /books/for-you?limit=20.
// Returns personalized recommendations (re-ranked popular books by
// tag/category overlap with user preferences).
func (h *Handler) ListForYou(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "preferences service not configured"))
		return
	}
	limit := parseLimit(c.Query("limit"))
	books, err := h.svc.ListForYou(c.Request.Context(), middleware.UserID(c), limit)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{
		"books": books,
		"limit": limit,
	})
}

func parseLimit(s string) int {
	if s == "" {
		return 20
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 1 {
		return 20
	}
	if n > 100 {
		return 100
	}
	return n
}

// ListSimilar handles GET /books/similar/:id.
// Returns books that share tags/categories with the given book.
func (h *Handler) ListSimilar(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	limit := parseLimit(c.Query("limit"))
	userID := middleware.UserID(c)
	books, err := h.svc.ListSimilar(c.Request.Context(), userID, bookID, limit)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"books": books, "limit": limit})
}

// ListBecauseYouRead handles GET /books/because-you-read.
// Returns books based on tags from the user's reading history.
func (h *Handler) ListBecauseYouRead(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	limit := parseLimit(c.Query("limit"))
	books, err := h.svc.ListBecauseYouRead(c.Request.Context(), middleware.UserID(c), limit)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"books": books, "limit": limit})
}

// ListHiddenGems handles GET /books/hidden-gems.
// Returns low-popularity books that match the user's taste profile.
func (h *Handler) ListHiddenGems(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	limit := parseLimit(c.Query("limit"))
	books, err := h.svc.ListHiddenGems(c.Request.Context(), middleware.UserID(c), limit)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"books": books, "limit": limit})
}

// ListSuggestedTags handles GET /tags/suggested.
// Returns tags the user might want to add to their preferences.
func (h *Handler) ListSuggestedTags(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	limit := parseLimit(c.Query("limit"))
	if limit > 20 {
		limit = 20
	}
	tags, err := h.svc.ListSuggestedTags(c.Request.Context(), middleware.UserID(c), limit)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"tags": tags, "limit": limit})
}

// GetInsights handles GET /users/me/insights.
// Returns the user's analytics dashboard (top tags, reading stats, favorite authors).
func (h *Handler) GetInsights(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	resp, err := h.svc.GetInsights(c.Request.Context(), middleware.UserID(c))
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, resp)
}

// --- Adult Content Toggle ---

// GetContentPreferences handles GET /users/me/content-preferences.
// Returns the adult content toggle state + age eligibility.
func (h *Handler) GetContentPreferences(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	resp, err := h.svc.GetContentPreferences(c.Request.Context(), middleware.UserID(c))
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, resp)
}

// UpdateContentPreferences handles PATCH /users/me/content-preferences.
// Body: {"adult_content_enabled": true}
// Returns 403 if user is under 18.
func (h *Handler) UpdateContentPreferences(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "service not configured"))
		return
	}
	var req UpdateContentPreferencesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
		return
	}
	resp, err := h.svc.UpdateContentPreferences(c.Request.Context(), middleware.UserID(c), req)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, resp)
}
