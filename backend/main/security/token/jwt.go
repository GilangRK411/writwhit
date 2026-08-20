// Package token implements JWT issuance, parsing and validation for the
// writwhit backend. It exposes a low-level JWTManager (HS256 signer/parser)
// plus three higher-level managers specialized by TokenType: access, refresh
// and id (OIDC-style). A composite Validator dispatches to the right
// manager based on the expected TokenType.
//
// All tokens share the dto.TokenClaims shape which embeds the standard
// jwt.RegisteredClaims (iss, sub, exp, iat, nbf, jti) plus writwhit-specific
// fields (uid, username, email, role, sid, fp, tt).
package token

import (
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/utils"
)

// JWTManager is the low-level HS256 signer/parser shared by every higher-level
// token manager. Secret, Issuer and TTLs come from config.JWT at construction
// time and are treated as immutable thereafter.
type JWTManager struct {
	Secret     []byte
	Issuer     string
	AccessTTL  time.Duration
	RefreshTTL time.Duration
}

// NewJWTManager builds a JWTManager from raw config values. secret should be
// at least 32 bytes long in production; this is enforced by config.Load.
func NewJWTManager(secret, issuer string, accessTTL, refreshTTL time.Duration) *JWTManager {
	return &JWTManager{
		Secret:     []byte(secret),
		Issuer:     issuer,
		AccessTTL:  accessTTL,
		RefreshTTL: refreshTTL,
	}
}

// Sign populates the standard claims (iat, nbf, iss, jti and — if not set by
// the caller — exp) and signs claims using HS256. Callers should pre-set
// ExpiresAt to either AccessTTL or RefreshTTL depending on the token type.
func (m *JWTManager) Sign(claims dto.TokenClaims) (string, error) {
	now := time.Now().UTC()
	if claims.IssuedAt == nil {
		claims.IssuedAt = jwt.NewNumericDate(now)
	}
	if claims.NotBefore == nil {
		claims.NotBefore = jwt.NewNumericDate(now)
	}
	if claims.Issuer == "" {
		claims.Issuer = m.Issuer
	}
	if claims.ID == "" {
		claims.ID = uuid.NewString()
	}
	if claims.ExpiresAt == nil {
		// Default to access TTL when caller didn't pick one.
		claims.ExpiresAt = jwt.NewNumericDate(now.Add(m.AccessTTL))
	}
	return m.SignCustom(&claims)
}

// SignCustom signs arbitrary jwt.Claims with HS256. Used by managers that need
// to embed extended claims beyond dto.TokenClaims (e.g. IDTokenManager adds
// name / preferred_username / email_verified).
func (m *JWTManager) SignCustom(claims jwt.Claims) (string, error) {
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	s, err := tok.SignedString(m.Secret)
	if err != nil {
		return "", fmt.Errorf("jwt sign: %w", err)
	}
	return s, nil
}

// Parse verifies the HS256 signature, validates expiry/nbf, and returns the
// parsed claims. On any failure it returns a wrapped error (callers may
// type-assert to *utils.AppError via utils.ErrUnauthorized where appropriate).
func (m *JWTManager) Parse(tokenStr string) (*dto.TokenClaims, error) {
	claims := &dto.TokenClaims{}
	parsed, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return m.Secret, nil
	}, jwt.WithValidMethods([]string{"HS256"}))
	if err != nil {
		return nil, fmt.Errorf("jwt parse: %w", err)
	}
	if !parsed.Valid {
		return nil, utils.ErrUnauthorized
	}
	return claims, nil
}

// Validate verifies tokenStr without returning the parsed claims. Useful for
// hot-path existence checks (e.g. websocket handshake).
func (m *JWTManager) Validate(tokenStr string) error {
	_, err := m.Parse(tokenStr)
	return err
}
