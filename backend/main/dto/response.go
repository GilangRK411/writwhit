// Package dto defines wire-format types for the writwhit HTTP API. Keeping
// request/response DTOs separate from GORM models lets the controller layer
// evolve the persistence schema without breaking clients, and avoids
// leaking internal fields (password hashes, internal timestamps) over the
// wire.
//
// This file hosts the generic envelope wrappers used by utils.OK /
// utils.Error / utils.Paginated.
package dto

import "time"

// Response is the canonical success envelope. Code mirrors the HTTP status
// so the body is self-describing; Message is human-friendly; Data is
// optional (e.g. for 204-style responses returned through OK).
type Response struct {
	Code      int         `json:"code"`
	Message   string      `json:"message"`
	Data      interface{} `json:"data,omitempty"`
	Timestamp int64       `json:"timestamp"`
}

// ErrorResponse is the canonical failure envelope. TraceID lets clients
// correlate error responses with server logs.
type ErrorResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Details interface{} `json:"details,omitempty"`
	TraceID string      `json:"trace_id"`
}

// PaginatedResponse wraps a list of items with paging metadata. Total is
// the count over all pages; TotalPages is derived client-side by callers
// if needed, but we pre-compute it for convenience.
type PaginatedResponse struct {
	Items      interface{} `json:"items"`
	Total      int64       `json:"total"`
	Page       int         `json:"page"`
	PageSize   int         `json:"page_size"`
	TotalPages int         `json:"total_pages"`
}

// IDResponse is a minimal response for create endpoints that only need to
// return the newly-created resource's identifier.
type IDResponse struct {
	ID string `json:"id"`
}

// NewResponse constructs a Response envelope with the given code/message/data
// and a current-time timestamp. Mostly used by tests.
func NewResponse(code int, message string, data interface{}) Response {
	return Response{
		Code:      code,
		Message:   message,
		Data:      data,
		Timestamp: time.Now().Unix(),
	}
}

// NewErrorResponse constructs an ErrorResponse with the given fields.
func NewErrorResponse(code int, message string, traceID string, details interface{}) ErrorResponse {
	return ErrorResponse{
		Code:    code,
		Message: message,
		Details: details,
		TraceID: traceID,
	}
}

// NewPaginatedResponse constructs a PaginatedResponse, computing TotalPages.
func NewPaginatedResponse(items interface{}, total int64, page, pageSize int) PaginatedResponse {
	totalPages := 0
	if pageSize > 0 {
		totalPages = int((total + int64(pageSize) - 1) / int64(pageSize))
	}
	return PaginatedResponse{
		Items:      items,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}
}
