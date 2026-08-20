// Package token — refresh_token.go implements the RefreshTokenManager. Unlike
// access tokens, refresh tokens are stateful: every issued refresh token must
// be recorded in a RefreshStore (allowlist). On rotation the old token is
// revoked and a fresh access+refresh pair is minted. This means a stolen
// refresh token can be invalidated server-side at any time, and re-use of a
// rotated refresh token is detectable (since the entry was already revoked).
package token

import (
        "context"
        "fmt"
        "net/http"
        "time"

        "github.com/golang-jwt/jwt/v5"
        "github.com/google/uuid"
        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// RefreshStore is the persistence contract for the refresh-token allowlist.
// Implementations must be safe for concurrent use.
//
// We use an allowlist approach: every refresh token must be in the store to
// be considered valid. Revoking removes the entry; rotating removes the old
// token's entry and stores the new one. The default implementation lives in
// the session package (session.Store satisfies this interface).
//
// The Store method accepts a sessionID so the implementation can maintain a
// reverse index (sessionID → set of refresh tokens) for single-session
// logout. Implementations that don't need the reverse index can ignore it.
type RefreshStore interface {
        // Store records that token was issued for userID under sessionID.
        // sessionID may be empty when the caller has no session binding.
        Store(ctx context.Context, token, userID, sessionID string) error
        // Validate returns nil iff token is still valid and bound to userID.
        Validate(ctx context.Context, token, userID string) error
        // Revoke removes token from the allowlist. Idempotent.
        Revoke(ctx context.Context, token string) error
        // RevokeAllForUser removes every refresh token for the given user.
        RevokeAllForUser(ctx context.Context, userID string) error
}

// RefreshTokenManager issues, rotates and revokes refresh tokens.
type RefreshTokenManager struct {
        jwt    *JWTManager
        store  RefreshStore
        access *AccessTokenManager
}

// NewRefreshTokenManager builds a RefreshTokenManager. access is required so
// that Rotate can mint a fresh access-token half of the pair without the
// caller having to plumb two managers around.
func NewRefreshTokenManager(j *JWTManager, store RefreshStore, access *AccessTokenManager) *RefreshTokenManager {
        return &RefreshTokenManager{jwt: j, store: store, access: access}
}

// Issue signs a new refresh token for the given user/session and records it in
// the allowlist. Returns (token, expiresAtUnix, error).
func (m *RefreshTokenManager) Issue(ctx context.Context, userID, username, email, role, sessionID string) (string, int64, error) {
        now := time.Now().UTC()
        exp := now.Add(m.jwt.RefreshTTL)
        jti := uuid.NewString()
        claims := dto.TokenClaims{
                UserID:    userID,
                Username:  username,
                Email:     email,
                Role:      role,
                SessionID: sessionID,
                TokenType: "refresh",
                RegisteredClaims: jwt.RegisteredClaims{
                        Subject:   userID,
                        ExpiresAt: jwt.NewNumericDate(exp),
                        IssuedAt:  jwt.NewNumericDate(now),
                        NotBefore: jwt.NewNumericDate(now),
                        ID:        jti,
                },
        }
        tok, err := m.jwt.Sign(claims)
        if err != nil {
                return "", 0, err
        }
        if err := m.store.Store(ctx, tok, userID, sessionID); err != nil {
                return "", 0, fmt.Errorf("store refresh token: %w", err)
        }
        return tok, exp.Unix(), nil
}

// Rotate revokes oldToken and issues a fresh access+refresh pair bound to the
// same user/session. The old refresh token must still be valid (present in the
// allowlist). Returns a dto.TokenPair or an *utils.AppError.
func (m *RefreshTokenManager) Rotate(ctx context.Context, oldToken string) (dto.TokenPair, error) {
        claims, err := m.jwt.Parse(oldToken)
        if err != nil {
                return dto.TokenPair{}, utils.ErrUnauthorized
        }
        if claims.TokenType != "refresh" {
                return dto.TokenPair{}, utils.ErrUnauthorized
        }
        if err := m.store.Validate(ctx, oldToken, claims.UserID); err != nil {
                return dto.TokenPair{}, utils.Wrap(err, http.StatusUnauthorized, "refresh token revoked")
        }
        // Revoke the presented refresh token before minting the new pair.
        if err := m.store.Revoke(ctx, oldToken); err != nil {
                logger.Warn("refresh rotate: failed to revoke old token", zap.Error(err))
        }
        accessTok, exp, err := m.access.Issue(
                claims.UserID, claims.Username, claims.Email, claims.Role, claims.SessionID, claims.Fingerprint,
        )
        if err != nil {
                return dto.TokenPair{}, fmt.Errorf("issue access: %w", err)
        }
        refreshTok, _, err := m.Issue(ctx, claims.UserID, claims.Username, claims.Email, claims.Role, claims.SessionID)
        if err != nil {
                return dto.TokenPair{}, fmt.Errorf("issue refresh: %w", err)
        }
        return dto.TokenPair{
                AccessToken:  accessTok,
                RefreshToken: refreshTok,
                ExpiresIn:    exp - time.Now().Unix(),
        }, nil
}

// Revoke removes token from the allowlist. Idempotent.
func (m *RefreshTokenManager) Revoke(ctx context.Context, token string) error {
        return m.store.Revoke(ctx, token)
}

// RevokeAllForUser revokes every refresh token for the given user. Used by the
// "logout all devices" flow.
func (m *RefreshTokenManager) RevokeAllForUser(ctx context.Context, userID string) error {
        return m.store.RevokeAllForUser(ctx, userID)
}
