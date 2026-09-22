// Package readingprogress — handler.go is the HTTP adapter for the read-side
// continue-reading endpoint. This is the ONLY file in main/modules/readingprogress/
// that imports gin — the same cohesion trade-off made for the popularity module
// (the entire feature lives in one package: model + repo + service + handler).
//
// Routes (registered in the auth-gated group — requires a logged-in user):
//
//	GET /api/v1/users/me/continue-reading?limit=10
package readingprogress

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
)

// Handler is the HTTP adapter for the continue-reading read endpoint.
type Handler struct {
	svc *Service
}

// NewHandler builds a Handler. svc may be nil — in that case the endpoint
// returns 503 (useful when read tracking is disabled via config).
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ListContinueReading handles GET /api/v1/users/me/continue-reading?limit=10.
func (h *Handler) ListContinueReading(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "reading progress service not configured"))
		return
	}
	userID := middleware.UserID(c)
	if userID == "" {
		utils.Error(c, utils.New(http.StatusInternalServerError, "auth context missing user id"))
		return
	}
	limit := parseLimit(c.Query("limit"))

	entries, err := h.svc.ListContinueReading(c.Request.Context(), userID, limit)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{
		"entries": entries,
		"limit":   limit,
	})
}

// parseLimit clamps the limit query param to [1, 50] with a default of 10.
func parseLimit(s string) int {
	if s == "" {
		return 10
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 1 {
		return 10
	}
	if n > 50 {
		return 50
	}
	return n
}
