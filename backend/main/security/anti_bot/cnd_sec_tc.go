// Package anti_bot — cnd_sec_tc.go implements the CDN security token: a
// short-lived JWT-like signed token issued after a client solves a challenge
// (proof-of-work, captcha, etc.). The token binds the challenge string into
// the JWT subject claim so replay against a different challenge is detected.
package anti_bot

import (
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/writwhit/backend/main/utils"
)

// CNDSecToken issues and verifies signed challenge tokens.
type CNDSecToken struct {
	secret string
	ttl    time.Duration
}

// NewCNDSecToken builds a token issuer signing with secret and expiring
// tokens after ttl.
func NewCNDSecToken(secret string, ttl time.Duration) *CNDSecToken {
	return &CNDSecToken{secret: secret, ttl: ttl}
}

// Issue signs a new CND security token bound to challenge. Empty challenge is
// allowed and produces an unbound token (useful for the first-contact issuance
// in anti_bot.Detector.IssueTokens where there is no specific challenge yet).
func (t *CNDSecToken) Issue(challenge string) (string, error) {
	now := time.Now().UTC()
	claims := jwt.RegisteredClaims{
		Subject:   challenge,
		IssuedAt:  jwt.NewNumericDate(now),
		NotBefore: jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(t.ttl)),
		ID:        uuid.NewString(),
		Issuer:    "writwhit-cnd",
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	s, err := tok.SignedString([]byte(t.secret))
	if err != nil {
		return "", fmt.Errorf("cnd_sec_tc sign: %w", err)
	}
	return s, nil
}

// Verify validates the token's signature, expiry and (when challenge is
// non-empty) that the subject matches the expected challenge.
func (t *CNDSecToken) Verify(token, challenge string) error {
	claims := &jwt.RegisteredClaims{}
	parsed, err := jwt.ParseWithClaims(token, claims, func(tk *jwt.Token) (interface{}, error) {
		if _, ok := tk.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", tk.Header["alg"])
		}
		return []byte(t.secret), nil
	}, jwt.WithValidMethods([]string{"HS256"}))
	if err != nil {
		return fmt.Errorf("cnd_sec_tc verify: %w", err)
	}
	if !parsed.Valid {
		return utils.ErrUnauthorized
	}
	if challenge != "" && claims.Subject != challenge {
		return utils.ErrUnauthorized
	}
	return nil
}

// Name returns the canonical cookie / header name for CND security tokens.
func (t *CNDSecToken) Name() string { return "cnd_sec_tc" }
