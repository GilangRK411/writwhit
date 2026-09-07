// Package authtoken — model.go defines the GORM model for the auth_tokens
// table, which stores one-shot tokens used for email verification and
// password reset flows.
//
// Security: the token is stored as a SHA-256 hash (never plaintext). The
// plaintext token exists only in the email link sent to the user. On lookup
// the server hashes the inbound token and matches against token_hash. This
// mirrors the API-key pattern in utils/hash.go — a DB leak does not directly
// expose usable tokens.
//
// Lifecycle:
//   1. Created by user.Service when a verification / reset is requested.
//   2. Consumed (consumed_at stamped) when the user clicks the link + the
//      corresponding service method runs successfully.
//   3. Expired rows are swept by a background goroutine (DeleteExpired) so
//      the table does not grow unboundedly.
package authtoken

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// Purpose constants tag each token's intended use. Stored in the purpose column.
const (
	PurposeEmailVerify   = "email_verify"
	PurposePasswordReset = "password_reset"
)

// AuthToken is the GORM model for the auth_tokens table.
type AuthToken struct {
	ID         string         `gorm:"primaryKey;type:text" json:"id"`
	UserID     string         `gorm:"size:36;not null;index" json:"user_id"`
	TokenHash  string         `gorm:"size:64;not null;uniqueIndex" json:"-"`
	Purpose    string         `gorm:"size:32;not null;index" json:"purpose"`
	ExpiresAt  time.Time      `gorm:"not null;index" json:"expires_at"`
	ConsumedAt gorm.DeletedAt `gorm:"index" json:"consumed_at,omitempty"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
}

// TableName overrides gorm's default pluralisation.
func (AuthToken) TableName() string { return "auth_tokens" }

// BeforeCreate seeds the primary key (UUID) when empty.
func (a *AuthToken) BeforeCreate(_ *gorm.DB) error {
	if a.ID == "" {
		a.ID = uuid.NewString()
	}
	return nil
}

// IsConsumed reports whether the token has already been used.
func (a *AuthToken) IsConsumed() bool {
	return a != nil && a.ConsumedAt.Valid
}

// IsExpired reports whether the token has passed its expiry.
func (a *AuthToken) IsExpired() bool {
	return a != nil && time.Now().UTC().After(a.ExpiresAt)
}

// init registers the AuthToken model with the database package so AutoMigrate
// picks it up when database.Connect runs. Idempotent.
func init() {
	database.RegisterModels(&AuthToken{})
}
