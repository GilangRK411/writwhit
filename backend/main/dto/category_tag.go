// Package dto — category.go defines wire types for categories and tags.
// These are DTOs only; GORM models live in main/controller/{category,tag}.
package dto

import "time"

// CategorySummary is the lightweight representation used inside BookResponse
// and the category list endpoint.
type CategorySummary struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description,omitempty"`
	Color       string `json:"color,omitempty"`
	Icon        string `json:"icon,omitempty"`
	UseCount    int    `json:"use_count"`
}

// CategoryResponse is the full representation returned by GET /categories/:slug.
type CategoryResponse struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description string    `json:"description,omitempty"`
	Color       string    `json:"color,omitempty"`
	Icon        string    `json:"icon,omitempty"`
	UseCount    int       `json:"use_count"`
	SortOrder   int       `json:"sort_order"`
	IsActive    bool      `json:"is_active"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// TagSummary is the lightweight representation used inside BookResponse and
// the tag list endpoint.
type TagSummary struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Slug       string `json:"slug"`
	ClickCount int    `json:"click_count"`
	UseCount   int    `json:"use_count"`
}

// TagResponse is the full representation returned by GET /tags/:slug.
type TagResponse struct {
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	Slug       string    `json:"slug"`
	ClickCount int       `json:"click_count"`
	UseCount   int       `json:"use_count"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}
