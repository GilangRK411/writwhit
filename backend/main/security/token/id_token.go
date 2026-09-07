// Package token — id_token.go implements the IDTokenManager, an OIDC-style
// identity token carrying user-info claims (name, preferred_username,
// email_verified) in addition to the standard TokenClaims. ID tokens are
// intended for clients that need to display user identity without an extra
// round-trip; they are NOT bearer credentials for API calls.
package token

import (
        "fmt"
        "time"

        "github.com/golang-jwt/jwt/v5"
        "github.com/google/uuid"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/utils"
)

// idClaims extends TokenClaims with the OIDC user-info fields requested by
// the spec. Embedding dto.TokenClaims keeps the standard + writwhit claims
// intact so ID tokens validate with the same parser as access tokens.
type idClaims struct {
        dto.TokenClaims
        Name              string `json:"name,omitempty"`
        PreferredUsername string `json:"preferred_username,omitempty"`
        EmailVerified     bool   `json:"email_verified"`
}

// IDTokenManager issues and verifies OIDC-style ID tokens.
type IDTokenManager struct {
        jwt *JWTManager
}

// NewIDTokenManager builds an IDTokenManager backed by j.
func NewIDTokenManager(j *JWTManager) *IDTokenManager {
        return &IDTokenManager{jwt: j}
}

// Issue signs a new ID token containing user-info claims. displayName is
// emitted as the `name` claim; username as `preferred_username`. emailVerified
// is the user's actual email-verification state (user.EmailVerified).
func (m *IDTokenManager) Issue(userID, username, email, displayName, role, sessionID string, emailVerified bool) (string, error) {
        now := time.Now().UTC()
        exp := now.Add(m.jwt.AccessTTL)
        c := idClaims{
                TokenClaims: dto.TokenClaims{
                        UserID:    userID,
                        Username:  username,
                        Email:     email,
                        Role:      role,
                        SessionID: sessionID,
                        TokenType: "id",
                        RegisteredClaims: jwt.RegisteredClaims{
                                Subject:   userID,
                                ExpiresAt: jwt.NewNumericDate(exp),
                                IssuedAt:  jwt.NewNumericDate(now),
                                NotBefore: jwt.NewNumericDate(now),
                                ID:        uuid.NewString(),
                        },
                },
                Name:              displayName,
                PreferredUsername: username,
                EmailVerified:     emailVerified,
        }
        tok, err := m.jwt.SignCustom(&c)
        if err != nil {
                return "", fmt.Errorf("sign id token: %w", err)
        }
        return tok, nil
}

// Verify parses and validates an ID token. Returns the embedded TokenClaims
// (the extra idClaims fields are dropped during parsing since callers needing
// them can re-parse the raw JWT).
func (m *IDTokenManager) Verify(tokenStr string) (*dto.TokenClaims, error) {
        claims, err := m.jwt.Parse(tokenStr)
        if err != nil {
                return nil, err
        }
        if claims.TokenType != "id" {
                return nil, utils.ErrUnauthorized
        }
        return claims, nil
}
