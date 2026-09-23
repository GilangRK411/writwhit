// Package popularity — handler.go: HTTP adapter for popularity endpoints.
// Public endpoints (no auth) — anonymous discovery:
//
//	GET /api/v1/books/popular?window=1d|7d|30d|all&limit=20&offset=0
//	GET /api/v1/books/trending?limit=20&offset=0         (alias: popular?window=1d)
//	GET /api/v1/books/hot?window=7d&limit=20&offset=0
//	GET /api/v1/books/rising?window=7d&limit=20&offset=0
//	GET /api/v1/books/top-rated?window=all&limit=20&offset=0
//	GET /api/v1/books/discussed?window=7d&limit=20&offset=0
//	GET /api/v1/books/finished?window=all&limit=20&offset=0
//	GET /api/v1/books/new?limit=20&offset=0              (sort by created_at DESC)
//
// Returns []BookSummary (lightweight wire payload). Frontend follows up with
// GET /books/:id for full detail.
package popularity

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/utils"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ListPopular handles GET /books/popular?window=7d&limit=20&offset=0.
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

// ListTrending handles GET /books/trending — alias for popular?window=1d.
// Surfaces real-time virality (last 24h) — distinct from popular (7d).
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
		"window": Window1d,
		"limit":  limit,
		"offset": offset,
	})
}

// ListHot handles GET /books/hot — momentum + volume (velocity×2 + reads).
func (h *Handler) ListHot(c *gin.Context) { h.listBySort(c, "hot", Window7d) }

// ListRising handles GET /books/rising — velocity only (momentum without volume).
func (h *Handler) ListRising(c *gin.Context) { h.listBySort(c, "rising", Window7d) }

// ListTopRated handles GET /books/top-rated — Bayesian rating.
func (h *Handler) ListTopRated(c *gin.Context) { h.listBySort(c, "top-rated", WindowAll) }

// ListDiscussed handles GET /books/discussed — comment volume.
func (h *Handler) ListDiscussed(c *gin.Context) { h.listBySort(c, "discussed", Window7d) }

// ListFinished handles GET /books/finished — read-through rate.
func (h *Handler) ListFinished(c *gin.Context) { h.listBySort(c, "finished", WindowAll) }

// listBySort is the shared handler for hot/rising/top-rated/discussed/finished.
// Endpoint name + default window are passed in; window query param overrides.
func (h *Handler) listBySort(c *gin.Context, endpoint, defaultWindow string) {
	if h.svc == nil {
		utils.Error(c, utils.New(http.StatusServiceUnavailable, "popularity service not configured"))
		return
	}
	window := c.DefaultQuery("window", defaultWindow)
	limit := parseLimit(c.Query("limit"))
	offset := parseOffset(c.Query("offset"))

	var (
		books []BookSummary
		err   error
		ctx   = c.Request.Context()
	)
	switch endpoint {
	case "hot":
		books, err = h.svc.ListHot(ctx, window, limit, offset)
	case "rising":
		books, err = h.svc.ListRising(ctx, window, limit, offset)
	case "top-rated":
		books, err = h.svc.ListTopRated(ctx, window, limit, offset)
	case "discussed":
		books, err = h.svc.ListDiscussed(ctx, window, limit, offset)
	case "finished":
		books, err = h.svc.ListFinished(ctx, window, limit, offset)
	default:
		utils.Error(c, utils.New(http.StatusInternalServerError, "unknown sort endpoint"))
		return
	}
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

// ListNew handles GET /books/new — sort by created_at DESC. Public books only.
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

// parseLimit clamps limit to [1, 200], default 20.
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

// parseOffset clamps offset to [0, ∞), default 0.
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
