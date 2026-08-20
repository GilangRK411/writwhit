// Package middleware hosts HTTP middleware for the writwhit backend: JWT
// bearer auth, CSRF protection, token-bucket rate limiting and session-guard
// enforcement. Each middleware follows the same conventions:
//
//   - errors are surfaced as *utils.AppError so utils.Error translates them;
//   - shared state is protected with sync.RWMutex;
//   - request-scoped data is stashed on the gin context under documented keys.
//
// auth.go provides JWT bearer authentication. RequireAuth extracts the
// Authorization: Bearer <token> header, validates it as an access token via
// token.Validator, and publishes the claims (user id, username, email, role,
// session id) onto the gin context so downstream handlers and the session
// guard can read them without re-parsing the token.
package middleware

import (
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/security/session"
	"github.com/writwhit/backend/main/security/token"
	"github.com/writwhit/backend/main/utils"
)

// Context keys published by RequireAuth / OptionalAuth. Handlers and the
// session guard read these via the package-level UserID/Username/Email/Role/
// SessionID/Claims helpers rather than touching gin.Context.Get directly.
const (
	ctxKeyUserID   = "user_id"
	ctxKeyUsername = "username"
	ctxKeyEmail    = "email"
	ctxKeyRole     = "role"
	ctxKeySession  = "session_id"
	ctxKeyClaims   = "claims"
	ctxKeySessionData = "session_data"
)

// bearerPrefix is the expected Authorization header scheme prefix (matched
// case-insensitively).
const bearerPrefix = "Bearer "

// AuthMiddleware wraps a token.Validator (for JWT verification) and an
// optional session.Manager (reserved for future integration with the session
// guard). It is safe for concurrent use.
type AuthMiddleware struct {
	validator  *token.Validator
	sessionMgr *session.Manager
}

// NewAuthMiddleware builds an AuthMiddleware. validator must be non-nil;
// sessionMgr may be nil if RequireAuth is not paired with the session guard.
func NewAuthMiddleware(validator *token.Validator, sessionMgr *session.Manager) *AuthMiddleware {
	return &AuthMiddleware{validator: validator, sessionMgr: sessionMgr}
}

// RequireAuth returns a gin.HandlerFunc that enforces a valid Bearer access
// token. On success the user id, username, email, role, session id and full
// claims are published on the gin context. On failure the request is aborted
// with utils.ErrUnauthorized.
func (m *AuthMiddleware) RequireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		raw := extractBearer(c)
		if raw == "" {
			utils.Error(c, utils.ErrUnauthorized)
			c.Abort()
			return
		}
		claims, err := m.validator.Validate(raw, "access")
		if err != nil {
			logger.WithContext(c.Request.Context()).Debug("auth: token validation failed",
				logger.RequestID(traceID(c)))
			utils.Error(c, utils.ErrUnauthorized)
			c.Abort()
			return
		}
		publishClaims(c, claims)
		c.Next()
	}
}

// OptionalAuth behaves like RequireAuth but does not reject requests without a
// token. When no (or invalid) token is present the context is populated with
// empty values so downstream handlers can treat anonymous and authenticated
// requests uniformly via the UserID/Role/... helpers.
func (m *AuthMiddleware) OptionalAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		raw := extractBearer(c)
		if raw == "" {
			publishEmpty(c)
			c.Next()
			return
		}
		claims, err := m.validator.Validate(raw, "access")
		if err != nil {
			logger.WithContext(c.Request.Context()).Debug("auth: optional token validation failed",
				logger.RequestID(traceID(c)))
			publishEmpty(c)
			c.Next()
			return
		}
		publishClaims(c, claims)
		c.Next()
	}
}

// RequireRole returns a gin.HandlerFunc that rejects requests whose role
// claim is not in roles. It MUST be installed after RequireAuth (or
// OptionalAuth followed by a manual auth check); otherwise every request
// will fail with utils.ErrForbidden because no role has been set on the
// context.
func (m *AuthMiddleware) RequireRole(roles ...string) gin.HandlerFunc {
	allowed := make(map[string]struct{}, len(roles))
	for _, r := range roles {
		allowed[r] = struct{}{}
	}
	return func(c *gin.Context) {
		role := Role(c)
		if role == "" {
			utils.Error(c, utils.ErrForbidden)
			c.Abort()
			return
		}
		if _, ok := allowed[role]; !ok {
			utils.Error(c, utils.ErrForbidden)
			c.Abort()
			return
		}
		c.Next()
	}
}

// extractBearer pulls the bearer token out of the Authorization header. An
// empty string is returned when the header is missing or malformed.
func extractBearer(c *gin.Context) string {
	h := c.GetHeader("Authorization")
	if h == "" {
		return ""
	}
	if !strings.HasPrefix(strings.ToLower(h), strings.ToLower(bearerPrefix)) {
		return ""
	}
	// Slice the original (case-preserved) header so the token bytes are intact.
	return strings.TrimSpace(h[len(bearerPrefix):])
}

// publishClaims writes the claim fields onto the gin context.
func publishClaims(c *gin.Context, claims *dto.TokenClaims) {
	if claims == nil {
		publishEmpty(c)
		return
	}
	c.Set(ctxKeyUserID, claims.UserID)
	c.Set(ctxKeyUsername, claims.Username)
	c.Set(ctxKeyEmail, claims.Email)
	c.Set(ctxKeyRole, claims.Role)
	c.Set(ctxKeySession, claims.SessionID)
	c.Set(ctxKeyClaims, claims)
}

// publishEmpty writes zero values onto the gin context for anonymous requests.
func publishEmpty(c *gin.Context) {
	c.Set(ctxKeyUserID, "")
	c.Set(ctxKeyUsername, "")
	c.Set(ctxKeyEmail, "")
	c.Set(ctxKeyRole, "")
	c.Set(ctxKeySession, "")
	c.Set(ctxKeyClaims, (*dto.TokenClaims)(nil))
}

// traceID returns the request-id stashed by the requestIDMiddleware, or ""
// when absent. Used only for log correlation.
func traceID(c *gin.Context) string {
	if v, ok := c.Get("trace_id"); ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return ""
}

// UserID returns the authenticated user id from the gin context. Returns ""
// for anonymous requests (OptionalAuth path) or when RequireAuth was not run.
func UserID(c *gin.Context) string { return stringFromCtx(c, ctxKeyUserID) }

// Username returns the authenticated username from the gin context.
func Username(c *gin.Context) string { return stringFromCtx(c, ctxKeyUsername) }

// Email returns the authenticated user email from the gin context.
func Email(c *gin.Context) string { return stringFromCtx(c, ctxKeyEmail) }

// Role returns the authenticated user role claim from the gin context.
func Role(c *gin.Context) string { return stringFromCtx(c, ctxKeyRole) }

// SessionID returns the authenticated session id from the gin context. This
// is the JWT sid claim, which the session guard uses to load the matching
// SessionData via session.Manager.GetByID.
func SessionID(c *gin.Context) string { return stringFromCtx(c, ctxKeySession) }

// Claims returns the full parsed JWT claims, or nil when not authenticated.
func Claims(c *gin.Context) *dto.TokenClaims {
	v, ok := c.Get(ctxKeyClaims)
	if !ok || v == nil {
		return nil
	}
	if claims, ok := v.(*dto.TokenClaims); ok {
		return claims
	}
	return nil
}

// SessionData returns the validated session record published by the session
// guard, or nil when the guard has not run.
func SessionData(c *gin.Context) *session.SessionData {
	v, ok := c.Get(ctxKeySessionData)
	if !ok || v == nil {
		return nil
	}
	if sd, ok := v.(*session.SessionData); ok {
		return sd
	}
	return nil
}

// stringFromCtx fetches a string value from the gin context, returning "" when
// the key is missing or holds a non-string value.
func stringFromCtx(c *gin.Context, key string) string {
	v, ok := c.Get(key)
	if !ok || v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}
