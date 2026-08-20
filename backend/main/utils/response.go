// Package utils — response.go centralizes Gin JSON response helpers.
// All HTTP responses go through these helpers so the wire format stays
// consistent (dto.Response / dto.ErrorResponse envelopes). Handlers should
// never call c.JSON directly.
package utils

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/writwhit/backend/main/dto"
)

// traceIDKey is the gin context key used to stash a request trace id.
const traceIDKey = "trace_id"

// JSON writes a generic success envelope to the response.
func JSON(c *gin.Context, status int, data interface{}) {
	c.JSON(status, dto.Response{
		Code:      status,
		Message:   "ok",
		Data:      data,
		Timestamp: time.Now().Unix(),
	})
}

// OK is a shortcut for 200 + envelope.
func OK(c *gin.Context, data interface{}) {
	JSON(c, http.StatusOK, data)
}

// Created is a shortcut for 201 + envelope.
func Created(c *gin.Context, data interface{}) {
	JSON(c, http.StatusCreated, data)
}

// NoContent writes a 204 with no body.
func NoContent(c *gin.Context) {
	c.Status(http.StatusNoContent)
}

// Error writes a dto.ErrorResponse envelope. If err is an *AppError, its
// Code is used; otherwise we fall back to 500. A trace id (from gin context
// or freshly generated) is attached so clients can correlate with logs.
func Error(c *gin.Context, err error) {
	code := http.StatusInternalServerError
	message := "internal server error"
	var details interface{}

	if ae, ok := IsAppError(err); ok {
		code = ae.Code
		if ae.Message != "" {
			message = ae.Message
		}
		if ae.Err != nil {
			// Expose the wrapped error message only for non-5xx codes; for
			// server errors we hide the underlying cause from clients.
			if code < 500 {
				details = ae.Err.Error()
			}
		}
	}

	traceID, exists := c.Get(traceIDKey)
	if !exists {
		traceID = uuid.NewString()
	}

	c.JSON(code, dto.ErrorResponse{
		Code:     code,
		Message:  message,
		Details:  details,
		TraceID:  toString(traceID),
	})
}

// Paginated writes a paginated envelope built from data + paging metadata.
func Paginated(c *gin.Context, data interface{}, total int64, page, pageSize int) {
	totalPages := 0
	if pageSize > 0 {
		totalPages = int((total + int64(pageSize) - 1) / int64(pageSize))
	}
	c.JSON(http.StatusOK, dto.PaginatedResponse{
		Items:      data,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	})
}

// toString is a small helper for the trace id since it may be stored as any.
func toString(v interface{}) string {
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}
