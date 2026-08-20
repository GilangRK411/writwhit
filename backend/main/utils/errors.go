// Package utils hosts cross-cutting helpers used across handlers, services,
// and middleware. The errors.go file defines a typed AppError that pairs an
// HTTP status code with a human-readable message, along with a small set of
// pre-defined sentinel errors that handlers can return to drive consistent
// HTTP responses via response.Error().
package utils

import (
	"errors"
	"net/http"
)

// AppError pairs an HTTP status code with a user-facing message and an
// optional wrapped underlying error. It is the canonical error type returned
// from service-layer functions.
type AppError struct {
	Code    int    // HTTP status code (e.g. http.StatusNotFound)
	Message string // user-safe message
	Err     error  // optional underlying error (for logging / Unwrap)
}

// Error implements the error interface.
func (e *AppError) Error() string {
	if e.Err != nil {
		return e.Message + ": " + e.Err.Error()
	}
	return e.Message
}

// Unwrap allows errors.Is / errors.As to traverse the underlying cause.
func (e *AppError) Unwrap() error {
	return e.Err
}

// New constructs an AppError without an underlying cause.
func New(code int, msg string) *AppError {
	return &AppError{Code: code, Message: msg}
}

// Wrap attaches an HTTP code and message to an existing error so callers
// can add context while preserving the original for `errors.Is` checks.
func Wrap(err error, code int, msg string) *AppError {
	return &AppError{Code: code, Message: msg, Err: err}
}

// IsAppError type-asserts err (or any error in its Unwrap chain) to *AppError
// and returns it together with true; otherwise it returns (nil, false).
// Handlers should call this to extract the HTTP status code before falling
// back to a generic 500.
func IsAppError(err error) (*AppError, bool) {
	var ae *AppError
	if errors.As(err, &ae) {
		return ae, true
	}
	return nil, false
}

// Pre-defined sentinel AppErrors. Handlers and services should prefer
// wrapping these via Wrap(err, code, msg) when they want to attach cause
// information, but returning them directly is also supported.
var (
	ErrNotFound        = New(http.StatusNotFound, "resource not found")
	ErrUnauthorized   = New(http.StatusUnauthorized, "unauthorized")
	ErrForbidden      = New(http.StatusForbidden, "forbidden")
	ErrBadRequest     = New(http.StatusBadRequest, "bad request")
	ErrInternal       = New(http.StatusInternalServerError, "internal server error")
	ErrConflict       = New(http.StatusConflict, "conflict")
	ErrTooManyRequests = New(http.StatusTooManyRequests, "too many requests")
)
