// Package rating — handler.go is the HTTP adapter for the rating domain.
//
// Routes the wiring agent should register:
//
//	POST   /books/:id/rating    rating.Handler.Rate        (auth)
//	GET    /books/:id/rating    rating.Handler.GetMyRating  (auth)
//	GET    /books/:id/ratings   rating.Handler.GetBookStats (public)
//	DELETE /books/:id/rating    rating.Handler.DeleteRating (auth)
package rating

import (
	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/middleware"
	"github.com/writwhit/backend/main/utils"
	"go.uber.org/zap"
)

// Handler is the HTTP adapter for the rating domain.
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

// rateRequest is the body of POST /books/:id/rating.
type rateRequest struct {
	Score int `json:"score" binding:"required,min=1,max=5"`
}

// Rate handles POST /books/:id/rating. Requires auth. Sets or updates the
// authenticated user's rating on the book. Body: {"score": 4}.
func (h *Handler) Rate(c *gin.Context) {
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
	var req rateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.Wrap(err, 400, "invalid request body"))
		return
	}
	created, err := h.svc.Rate(c.Request.Context(), userID, bookID, req.Score)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"score": req.Score, "created": created})
}

// GetMyRating handles GET /books/:id/rating. Requires auth. Returns the
// authenticated user's score on the book (404 when not yet rated).
func (h *Handler) GetMyRating(c *gin.Context) {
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
	score, err := h.svc.GetMyRating(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"score": score})
}

// GetBookStats handles GET /books/:id/ratings. Public. Returns the book's
// rating_count + rating_avg.
func (h *Handler) GetBookStats(c *gin.Context) {
	bookID := c.Param("id")
	if bookID == "" {
		utils.Error(c, utils.ErrBadRequest)
		return
	}
	count, avg, err := h.svc.GetBookStats(c.Request.Context(), bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"rating_count": count, "rating_avg": avg})
}

// DeleteRating handles DELETE /books/:id/rating. Requires auth. Removes the
// authenticated user's rating on the book. Idempotent.
func (h *Handler) DeleteRating(c *gin.Context) {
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
	removed, err := h.svc.DeleteRating(c.Request.Context(), userID, bookID)
	if err != nil {
		utils.Error(c, err)
		return
	}
	utils.OK(c, gin.H{"removed": removed})
}
