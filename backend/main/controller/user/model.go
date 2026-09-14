// Package user — model.go defines the GORM model for the User entity (the
// author / account holder). The model is the persistence shape; the wire
// representation is dto.UserResponse / dto.UserProfileResponse, produced by
// the ToDTO / ToProfileDTO helpers below.
//
// The model self-registers with the database package via init() so that
// database.Connect's AutoMigrate picks it up without requiring the wiring
// layer to import every controller package explicitly. Each controller's
// model.go follows the same convention to avoid a central registration
// point that would create import cycles with main/app.
package user

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// User is the GORM model for the users table. It holds the canonical account
// record: credentials (PasswordHash is bcrypt'd), profile fields, role /
// status flags, and timestamps. Soft-delete is provided by DeletedAt so that
// account deletion is reversible from the data layer (the API exposes it as
// a hard delete).
type User struct {
        ID              string         `gorm:"primaryKey;type:text" json:"id"`
        Username        string         `gorm:"uniqueIndex;size:50;not null" json:"username"`
        Email           string         `gorm:"uniqueIndex;size:255;not null" json:"email"`
        PasswordHash    string         `gorm:"size:255;not null" json:"-"`
        DisplayName     string         `gorm:"uniqueIndex;size:100;not null" json:"display_name"`
        Bio             string         `gorm:"type:text" json:"bio"`
        Description     string         `gorm:"type:text" json:"description"`
        Location        string         `gorm:"size:255" json:"location"`
        Website         string         `gorm:"size:500" json:"website"`
        AvatarURL       string         `gorm:"size:500" json:"avatar_url"`
        CoverProfileURL string         `gorm:"size:500" json:"cover_profile_url"`
        Role            string         `gorm:"size:20;default:'user';index" json:"role"`
        Status          string         `gorm:"size:20;default:'active';index" json:"status"`
        EmailVerified   bool           `gorm:"default:false" json:"email_verified"`
        BirthDate       *time.Time     `gorm:"index" json:"birth_date,omitempty"`
        LastLoginAt     *time.Time     `json:"last_login_at,omitempty"`
        CreatedAt       time.Time      `json:"created_at"`
        UpdatedAt       time.Time      `json:"updated_at"`
        DeletedAt       gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName overrides gorm's default pluralised name ("users" is already what
// gorm would derive, but being explicit avoids surprises if the struct is
// ever renamed).
func (User) TableName() string { return "users" }

// ToDTO converts the model into the canonical wire representation. Sensitive
// fields (PasswordHash, DeletedAt) never reach the wire because they are
// tagged `json:"-"` on the model and omitted from dto.UserResponse.
func (u *User) ToDTO() dto.UserResponse {
        return dto.UserResponse{
                ID:              u.ID,
                Username:        u.Username,
                Email:           u.Email,
                EmailVerified:   u.EmailVerified,
                DisplayName:     u.DisplayName,
                Bio:             u.Bio,
                Description:     u.Description,
                Location:        u.Location,
                Website:         u.Website,
                AvatarURL:       u.AvatarURL,
                CoverProfileURL:  u.CoverProfileURL,
                BirthDate:       u.BirthDate,
                CreatedAt:       u.CreatedAt,
                UpdatedAt:       u.UpdatedAt,
        }
}

// ToProfileDTO extends ToDTO with relationship counts. The counts are passed
// in (rather than computed here) because computing them requires querying the
// follower and book tables, which would create a cross-domain dependency at
// the model layer. The service layer is responsible for fetching the counts
// and handing them in.
func (u *User) ToProfileDTO(followerCount, followingCount, bookCount int) dto.UserProfileResponse {
        return dto.UserProfileResponse{
                UserResponse:   u.ToDTO(),
                FollowerCount:  followerCount,
                FollowingCount: followingCount,
                BookCount:      bookCount,
        }
}

// BeforeCreate is a gorm hook that runs before INSERT. It assigns a UUID to
// the primary key if the caller didn't provide one, and seeds the role and
// status fields with sensible defaults so callers constructing a bare User{}
// don't need to know the magic strings.
func (u *User) BeforeCreate(tx *gorm.DB) error {
        if u.ID == "" {
                u.ID = uuid.NewString()
        }
        if u.Role == "" {
                u.Role = "user"
        }
        if u.Status == "" {
                u.Status = "active"
        }
        return nil
}

// init registers the User model with the database package so AutoMigrate
// picks it up when database.Connect runs. Each controller package's model.go
// follows the same convention; RegisterModels is idempotent (it appends to a
// slice) so there's no risk of double-registration if a single binary imports
// multiple controller packages.
func init() {
        database.RegisterModels(&User{})
}
