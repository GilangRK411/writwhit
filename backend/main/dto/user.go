// Package dto — user.go defines user-related request/response DTOs.
//
// IMPORTANT: This file deliberately does NOT import the controller/user
// package (which owns the User GORM model). Doing so would create a cycle
// (controller/user → dto, dto → controller/user). Instead, controllers
// provide a ToDTO() method that returns dto.UserResponse. See TODO(task-4).
package dto

import "time"

// RegisterRequest is the body of POST /auth/register.
type RegisterRequest struct {
        Username    string `json:"username"    binding:"required,min=3,max=32"`
        Email       string `json:"email"       binding:"required,email"`
        Password    string `json:"password"    binding:"required,min=8,max=128"`
        DisplayName string `json:"display_name" binding:"omitempty,max=64"`
        BirthDate    *time.Time `json:"birth_date,omitempty"`
}

// LoginRequest is the body of POST /auth/login. EmailOrUsername accepts either.
type LoginRequest struct {
        EmailOrUsername string `json:"email_or_username" binding:"required"`
        Password        string `json:"password"           binding:"required"`
}

// RefreshRequest is the body of POST /auth/refresh. RefreshToken may also
// be sourced from the httpOnly cookie when present.
type RefreshRequest struct {
        RefreshToken string `json:"refresh_token"`
}

// UpdateProfileRequest is the body of PATCH /users/me. All fields are
// pointers so omitted fields are not modified (partial update).
type UpdateProfileRequest struct {
        DisplayName     *string     `json:"display_name,omitempty"`
        Bio             *string     `json:"bio,omitempty"`
        Description     *string     `json:"description,omitempty"`
        Location        *string     `json:"location,omitempty"`
        Website         *string     `json:"website,omitempty"`
        AvatarURL       *string     `json:"avatar_url,omitempty"`
        CoverProfileURL *string     `json:"cover_profile_url,omitempty"`
        BirthDate       **time.Time `json:"birth_date,omitempty"`
}

// UserResponse is the canonical user representation returned to clients.
// It omits sensitive fields like password hashes and salts.
type UserResponse struct {
        ID              string    `json:"id"`
        Username        string    `json:"username"`
        Email           string    `json:"email"`
        EmailVerified   bool      `json:"email_verified"`
        DisplayName     string    `json:"display_name"`
        Bio             string    `json:"bio"`
        Description     string    `json:"description"`
        Location        string    `json:"location"`
        Website         string    `json:"website"`
        AvatarURL       string    `json:"avatar_url"`
        CoverProfileURL string    `json:"cover_profile_url"`
        BirthDate       *time.Time `json:"birth_date,omitempty"`
        CreatedAt       time.Time `json:"created_at"`
        UpdatedAt       time.Time `json:"updated_at"`
}

// UserProfileResponse extends UserResponse with relationship counts. Used by
// GET /users/:id (public profile view).
type UserProfileResponse struct {
        UserResponse
        FollowerCount  int `json:"follower_count"`
        FollowingCount int `json:"following_count"`
        BookCount      int `json:"book_count"`
}

// AuthResponse is returned by login/register/refresh endpoints. It contains
// the token pair plus the authenticated user.
type AuthResponse struct {
        AccessToken  string       `json:"access_token"`
        RefreshToken string       `json:"refresh_token,omitempty"`
        ExpiresIn    int64        `json:"expires_in"`
        User         UserResponse `json:"user"`
}

// ChangeEmailRequest is the body of POST /users/me/email.
// Requires current password verification for security.
type ChangeEmailRequest struct {
        CurrentPassword string `json:"current_password" binding:"required"`
        NewEmail        string `json:"new_email"       binding:"required,email"`
        ConfirmEmail    string `json:"confirm_email"   binding:"required,email"`
}

// UserListResponse is a paginated list of UserResponse. Used by /users.
type UserListResponse struct {
        Items []UserResponse `json:"items"`
}

// UserSummary is the lightweight user representation used to enrich
// responses that need to attribute an action (e.g. a comment, like, or
// bookmark) to a user without the full UserResponse fields (email, bio, timestamps).
type UserSummary struct {
        ID          string `json:"id"`
        Username    string `json:"username"`
        DisplayName string `json:"display_name"`
        AvatarURL   string `json:"avatar_url"`
}
