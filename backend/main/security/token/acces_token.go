// Package token — acces_token.go hosts the AccessTokenManager, which issues
// and verifies short-lived JWTs tagged with TokenType="access". Access tokens
// are the primary bearer credential for the writwhit API; their lifetime is
// governed by config.JWT.AccessTokenTTL.
package token

import (
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/utils"
)

// AccessTokenManager issues and verifies access tokens.
type AccessTokenManager struct {
	jwt *JWTManager
}

// NewAccessTokenManager builds an AccessTokenManager backed by j.
func NewAccessTokenManager(j *JWTManager) *AccessTokenManager {
	return &AccessTokenManager{jwt: j}
}

// Issue signs a new access token for the given user/session. fingerprint is
// the (optional) browser fingerprint hash to bind into the token. Returns
// (token, expiresAtUnix, error).
func (m *AccessTokenManager) Issue(userID, username, email, role, sessionID, fingerprint string) (string, int64, error) {
	now := time.Now().UTC()
	exp := now.Add(m.jwt.AccessTTL)
	claims := dto.TokenClaims{
		UserID:      userID,
		Username:    username,
		Email:       email,
		Role:        role,
		SessionID:   sessionID,
		Fingerprint: fingerprint,
		TokenType:   "access",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			ExpiresAt: jwt.NewNumericDate(exp),
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ID:        uuid.NewString(),
		},
	}
	tok, err := m.jwt.Sign(claims)
	if err != nil {
		return "", 0, err
	}
	return tok, exp.Unix(), nil
}

// Verify parses and validates an access token. Returns the claims if the token
// is well-formed, unexpired, and tagged as TokenType="access".
func (m *AccessTokenManager) Verify(tokenStr string) (*dto.TokenClaims, error) {
	claims, err := m.jwt.Parse(tokenStr)
	if err != nil {
		return nil, err
	}
	if claims.TokenType != "access" {
		return nil, utils.ErrUnauthorized
	}
	return claims, nil
}
