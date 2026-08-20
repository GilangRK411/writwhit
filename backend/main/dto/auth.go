// Package dto — auth.go defines authentication & token DTOs.
//
// TokenClaims embeds jwt.RegisteredClaims so we get standard JWT fields
// (iss, sub, exp, iat, jti) for free, then layers writwhit-specific claims
// (user id, role, session id, optional fingerprint hash, token type tag).
package dto

import "github.com/golang-jwt/jwt/v5"

// TokenClaims is the JWT claims payload for writwhit access and refresh
// tokens. TokenType ("access" or "refresh") is used to prevent refresh
// tokens from being used as access tokens and vice versa.
type TokenClaims struct {
	jwt.RegisteredClaims
	UserID      string `json:"uid"`
	Username    string `json:"username"`
	Email       string `json:"email"`
	Role        string `json:"role"`
	SessionID   string `json:"sid"`
	Fingerprint string `json:"fp,omitempty"`
	TokenType   string `json:"tt"`
}

// TokenPair bundles an access token with its corresponding refresh token
// and the access token's lifetime in seconds.
type TokenPair struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int64  `json:"expires_in"`
}

// VerifyTokenRequest is the body of POST /auth/verify. Used by clients
// that want to validate a token out-of-band (e.g. websocket handshake).
type VerifyTokenRequest struct {
	Token string `json:"token" binding:"required"`
}

// VerifyTokenResponse is the result of POST /auth/verify.
type VerifyTokenResponse struct {
	Valid     bool   `json:"valid"`
	UserID    string `json:"user_id,omitempty"`
	ExpiresAt int64  `json:"expires_at,omitempty"`
}

// LogoutRequest is the body of POST /auth/logout. AllDevices=false (default)
// revokes only the current session; true revokes every session for the user.
type LogoutRequest struct {
	AllDevices bool `json:"all_devices"`
}
