// Package popularity — handler.go is the HTTP adapter for the popularity
// service. This is the ONLY file in main/modules/popularity/ that imports gin
// — a deliberate trade-off for cohesion (the entire popularity feature lives
// in one package: model + weights + repo + signals + scorer + service + handler).
//
// Routes (registered as PUBLIC — no auth required, so anonymous users can
// discover popular books):
//
//	GET /api/v1/books/popular?window=1d|7d|30d|all&limit=20&offset=0
//	GET /api/v1/books/trending?limit=20&offset=0   (alias for popular?window=7d)
//	GET /api/v1/books/new?limit=20&offset=0        (sort by created_at DESC)
package popularity

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/utils"
)

// Handler is the HTTP adapter for the popularity service.
type Handler struct {
	svc *Service
}

// NewHandler builds a Handler. svc may be nil — in that case every endpoint
// returns 503 (useful when popularity is disabled via config).
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ListPopular handles GET /api/v1/books/popular?window=1d|7d|30d|all&limit=20&offset=0.
func (h *Handler) ListPopular(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "popularity service not configured"))
		return
	}
	window := c.DefaultQuery("window", Window7d)
	limit := parseLimit(c.Query("limit"))
	offset := parseOffset(c.Query("offset"))

	books, err := h.svc.ListPopular(c.Request.Context(), window, limit, offset)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{
		"books":  books,
		"window": window,
		"limit":  limit,
		"offset": offset,
	})
}

// ListTrending handles GET /api/v1/books/trending?limit=20&offset=0.
func (h *Handler) ListTrending(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "popularity service not configured"))
		return
	}
	limit := parseLimit(c.Query("limit"))
	offset := parseOffset(c.Query("offset"))

	books, err := h.svc.ListTrending(c.Request.Context(), limit, offset)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{
		"books":  books,
		"window": Window7d,
		"limit":  limit,
		"offset": offset,
	})
}

// ListNew handles GET /api/v1/books/new?limit=20&offset=0.
func (h *Handler) ListNew(c *gin.Context) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "popularity service not configured"))
		return
	}
	limit := parseLimit(c.Query("limit"))
	offset := parseOffset(c.Query("offset"))

	books, err := h.svc.ListNew(c.Request.Context(), limit, offset)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{
		"books":  books,
		"limit":  limit,
		"offset": offset,
	})
}

// parseLimit clamps the limit query param to [1, 200] with a default of 20.
func parseLimit(s string) int {
	if s == "" {
		return 20
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 1 {
		return 20
	}
	if n > 200 {
		return 200
	}
	return n
}

// parseOffset clamps the offset query param to [0, ∞) with a default of 0.
func parseOffset(s string) int {
	if s == "" {
		return 0
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 0 {
		return 0
	}
	return n
}
