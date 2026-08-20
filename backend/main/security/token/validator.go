// Package token — validator.go is a thin composite validator that dispatches
// to the appropriate per-type manager based on an expected TokenType. It is
// the canonical entry point used by middleware (auth middleware) so that
// callers don't have to choose between access/refresh/id managers themselves.
package token

import (
	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/utils"
)

// Validator is a composite token validator wrapping the three per-type
// managers. It is safe for concurrent use.
type Validator struct {
	access  *AccessTokenManager
	refresh *RefreshTokenManager
	id      *IDTokenManager
}

// NewValidator builds a Validator over the three concrete managers. All three
// must be non-nil.
func NewValidator(a *AccessTokenManager, r *RefreshTokenManager, i *IDTokenManager) *Validator {
	return &Validator{access: a, refresh: r, id: i}
}

// Validate verifies tokenStr expecting the given TokenType. Valid values are
// "access", "refresh" and "id". For refresh tokens only the JWT signature and
// claim shape are checked — callers needing to enforce allowlist membership
// should go through RefreshTokenManager.Rotate or RefreshStore.Validate.
func (v *Validator) Validate(tokenStr string, expectedType string) (*dto.TokenClaims, error) {
	switch expectedType {
	case "access":
		return v.access.Verify(tokenStr)
	case "refresh":
		c, err := v.refresh.jwt.Parse(tokenStr)
		if err != nil {
			return nil, err
		}
		if c.TokenType != "refresh" {
			return nil, utils.ErrUnauthorized
		}
		return c, nil
	case "id":
		return v.id.Verify(tokenStr)
	default:
		return nil, utils.ErrBadRequest
	}
}

// ValidateAny validates tokenStr regardless of TokenType. Useful when the
// caller only needs to know "is this a valid writwhit-issued JWT?" (e.g.
// POST /auth/verify).
func (v *Validator) ValidateAny(tokenStr string) (*dto.TokenClaims, error) {
	return v.refresh.jwt.Parse(tokenStr)
}
