// Package user — handler.go is the HTTP adapter for the user domain. Each
// method maps to a single route (see RegisterRoutes in main/app). Handlers
// parse the request, call into the service, and translate the result into
// a JSON envelope via utils.OK / utils.Created / utils.Error.
//
// Auth context (user id, username, session id) is read via the middleware
// helpers (middleware.UserID etc.) rather than re-parsing the JWT, so the
// handler stays agnostic of the token implementation.
package user

import (
        "context"
        "net/http"
        "strconv"
        "strings"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/storage"
        "github.com/writwhit/backend/main/utils"
        "github.com/writwhit/backend/main/security/fingerprint"
        "go.uber.org/zap"
)

// CountsProvider optionally enriches UserProfileResponse with follower /
// following / book counts. The handler accepts one (settable via
// WithCountsProvider) but works without it — when nil, counts default to zero. 
type CountsProvider interface {
        CountsFor(ctx context.Context, userID string) (followers, following, books int, err error)
}

// Handler is the HTTP adapter for the user domain.
type Handler struct {
        svc    *Service
        counts CountsProvider // optional; nil = zero counts
        fpExtractor *fingerprint.Extractor
        logger *zap.Logger
}

// NewHandler builds a Handler. log may be nil (defaults to logger.L).
func NewHandler(svc *Service, log *zap.Logger) *Handler {
        if log == nil {
                log = logger.L
        }
        return &Handler{svc: svc, logger: log, fpExtractor: fingerprint.NewExtractor()}
}

// resolveFingerprint returns the fingerprint string to use for the current request. It first checks for an X-Fingerprint header, then falls back to
// computing a fingerprint from the request headers via the configured
// Extractor. Returns "" if neither source yields a fingerprint.        
func (h *Handler) resolveFingerprint(c *gin.Context) string {
    if fp := c.GetHeader("X-Fingerprint"); fp != "" {
        return fp
    }
    if h.fpExtractor != nil {
        if fp, err := h.fpExtractor.FromHeaders(c.Request.Header); err == nil && fp != nil {
            return fp.Hash
        }
    }
    return ""
}

// WithCountsProvider installs a CountsProvider and returns h for chaining.
// When set, GetProfile / GetPublicProfile will look up follower / following
// / book counts via cp before serialising the response.
func (h *Handler) WithCountsProvider(cp CountsProvider) *Handler {
        h.counts = cp
        return h
}

// Register handles POST /auth/register. It parses the request body, calls
// the service to create the user + issue tokens, and returns the
// AuthResponse envelope with a 201 status.
func (h *Handler) Register(c *gin.Context) {
        var req dto.RegisterRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.Register(
                c.Request.Context(),
                req,
                c.Writer,
                c.Request,
                middleware.ClientIP(c),
                c.Request.UserAgent(),
                h.resolveFingerprint(c),
        )
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.Created(c, resp)
}

// Login handles POST /auth/login.
func (h *Handler) Login(c *gin.Context) {
        var req dto.LoginRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.Login(
                c.Request.Context(),
                req,
                c.Writer,
                c.Request,
                middleware.ClientIP(c),
                c.Request.UserAgent(),
                h.resolveFingerprint(c),
        )
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// Refresh handles POST /auth/refresh. The refresh token may be in the body
// (dto.RefreshRequest) or — if the body is empty — in the writwhit_refresh
// cookie (which now carries the actual refresh token, not the session ID).
// This dual-source approach lets SPA clients use either storage.
func (h *Handler) Refresh(c *gin.Context) {
        var req dto.RefreshRequest
        _ = c.ShouldBindJSON(&req)
        if req.RefreshToken == "" {
                if ck, err := c.Cookie("writwhit_refresh"); err == nil {
                        req.RefreshToken = ck
                }
        }
        if req.RefreshToken == "" {
                utils.Error(c, utils.New(http.StatusBadRequest, "refresh token required"))
                return
        }
        resp, err := h.svc.Refresh(c.Request.Context(), req.RefreshToken)
        if err != nil {
                utils.Error(c, err)
                return
        }
        h.svc.SetRefreshCookie(c.Writer, resp.RefreshToken)
        utils.OK(c, resp)
}

// Logout handles POST /auth/logout. Requires auth. The all_devices flag in
// the body controls whether every session for the user is revoked (true)
// or just the current one (false, default).
func (h *Handler) Logout(c *gin.Context) {
        var req dto.LogoutRequest
        _ = c.ShouldBindJSON(&req)
        accessToken := extractBearer(c)
        sessionID := middleware.SessionID(c)
        if err := h.svc.Logout(c.Request.Context(), c.Writer, accessToken, sessionID, req.AllDevices); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"logged_out": true})
}

// GetProfile handles GET /users/me. Requires auth.
func (h *Handler) GetProfile(c *gin.Context) {
        userID := middleware.UserID(c)
        profile, err := h.svc.GetProfile(c.Request.Context(), userID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        if h.counts != nil {
                if f, fo, b, err := h.counts.CountsFor(c.Request.Context(), userID); err == nil {
                        profile.FollowerCount = f
                        profile.FollowingCount = fo
                        profile.BookCount = b
                } else {
                        h.logger.Warn("GetProfile: counts lookup failed", zap.Error(err))
                }
        }
        utils.OK(c, profile)
}

// GetPublicProfile handles GET /users/:username.
func (h *Handler) GetPublicProfile(c *gin.Context) {
        username := c.Param("username")
        if username == "" {
                utils.Error(c, utils.ErrBadRequest)
                return
        }
        profile, err := h.svc.GetPublicProfile(c.Request.Context(), username, middleware.UserID(c))
        if err != nil {
                utils.Error(c, err)
                return
        }
        if h.counts != nil {
                if f, fo, b, err := h.counts.CountsFor(c.Request.Context(), profile.ID); err == nil {
                        profile.FollowerCount = f
                        profile.FollowingCount = fo
                        profile.BookCount = b
                } else {
                        h.logger.Warn("GetPublicProfile: counts lookup failed", zap.Error(err))
                }
        }
        utils.OK(c, profile)
}

// GetPrivacySettings handles GET /users/me/privacy.
func (h *Handler) GetPrivacySettings(c *gin.Context) {
        userID := middleware.UserID(c)
        if userID == "" {
                utils.Error(c, utils.ErrUnauthorized)
                return
        }
        settings, err := h.svc.GetPrivacySettings(c.Request.Context(), userID)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, settings)
}

// UpdatePrivacySettings handles PATCH /users/me/privacy.
func (h *Handler) UpdatePrivacySettings(c *gin.Context) {
        userID := middleware.UserID(c)
        if userID == "" {
                utils.Error(c, utils.ErrUnauthorized)
                return
        }
        var req dto.UpdatePrivacySettingsRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        settings, err := h.svc.UpdatePrivacySettings(c.Request.Context(), userID, req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, settings)
}

// UpdateProfile handles PATCH /users/me. Requires auth.
func (h *Handler) UpdateProfile(c *gin.Context) {
        var req dto.UpdateProfileRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.UpdateProfile(c.Request.Context(), middleware.UserID(c), req)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// changePasswordRequest is the body of POST /users/me/password. Defined
// locally because the dto package deliberately doesn't include every
// derived request type.
type changePasswordRequest struct {
        OldPassword string `json:"old_password" binding:"required"`
        NewPassword string `json:"new_password" binding:"required,min=8,max=128"`
}

// ChangePassword handles POST /users/me/password. Requires auth.
func (h *Handler) ChangePassword(c *gin.Context) {
        var req changePasswordRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if err := h.svc.ChangePassword(c.Request.Context(), middleware.UserID(c), req.OldPassword, req.NewPassword); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"changed": true})
}

// DeleteAccount handles DELETE /users/me. Requires auth. Body must include
// the current password for re-verification.
func (h *Handler) DeleteAccount(c *gin.Context) {
        var req struct {
                Password string `json:"password" binding:"required"`
        }
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if err := h.svc.DeleteAccount(c.Request.Context(), middleware.UserID(c), req.Password); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
}

// UploadAvatar handles POST /users/me/avatar. Requires auth. Accepts a
// multipart/form-data upload with a "file" field (image/jpeg, image/png,
// image/webp, or image/gif, max 10 MB). Uploads the image to Cloudinary
// and returns the resulting URL.
func (h *Handler) UploadAvatar(c *gin.Context) {
        fh, err := c.FormFile("file")
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "missing 'file' field"))
                return
        }
        if _, err := storage.ValidateImage(fh); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid image"))
                return
        }
        f, err := fh.Open()
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "open uploaded file"))
                return
        }
        defer f.Close()
        url, err := h.svc.UploadAvatar(c.Request.Context(), middleware.UserID(c), f)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"avatar_url": url})
}

// DeleteAvatar handles DELETE /users/me/avatar. Requires auth. Removes the
// user's avatar from Cloudinary and clears the AvatarURL field.
func (h *Handler) DeleteAvatar(c *gin.Context) {
        if err := h.svc.DeleteAvatar(c.Request.Context(), middleware.UserID(c)); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
}

// UploadCoverProfile handles POST /users/me/cover. Requires auth. Accepts a
// multipart/form-data upload with a "file" field. Uploads the image to Cloudinary
// and returns the resulting URL.
func (h *Handler) UploadCoverProfile(c *gin.Context) {
        fh, err := c.FormFile("file")
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "missing 'file' field"))
                return
        }
        if _, err := storage.ValidateImage(fh); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid image"))
                return
        }
        f, err := fh.Open()
        if err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "open uploaded file"))
                return
        }
        defer f.Close()
        url, err := h.svc.UploadCoverProfile(c.Request.Context(), middleware.UserID(c), f)
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"cover_profile_url": url})
}

// DeleteCoverProfile handles DELETE /users/me/cover. Requires auth. Removes
// the user's profile cover image from Cloudinary and clears the
// CoverProfileURL field.
func (h *Handler) DeleteCoverProfile(c *gin.Context) {
        if err := h.svc.DeleteCoverProfile(c.Request.Context(), middleware.UserID(c)); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, map[string]bool{"deleted": true})
}

// ChangeEmail handles POST /users/me/email. Requires auth + current password.
func (h *Handler) ChangeEmail(c *gin.Context) {
        var req dto.ChangeEmailRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        resp, err := h.svc.ChangeEmail(
                c.Request.Context(),
                middleware.UserID(c),
                req.CurrentPassword,
                req.NewEmail,
                req.ConfirmEmail,
        )
        if err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, resp)
}

// extractBearer pulls the bearer token out of the Authorization header.
// Returns "" when the header is missing or malformed. The middleware
// package has an equivalent helper but it is unexported; duplicating it
// here keeps the user package free of a private-API dependency. The wiring
// agent may expose a shared helper in a future refactor.
func extractBearer(c *gin.Context) string {
        h := c.GetHeader("Authorization")
        const prefix = "Bearer "
        if len(h) <= len(prefix) {
                return ""
        }
        if !strings.EqualFold(h[:len(prefix)], prefix) {
                return ""
        }
        return h[len(prefix):]
}

// parsePaging extracts page + page_size from query params with sensible
// defaults (page=1, page_size=20, max 100). Shared across handler methods.
func parsePaging(c *gin.Context) (int, int) {
        page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
        if page < 1 {
                page = 1
        }
        pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
        if pageSize < 1 {
                pageSize = 20
        }
        if pageSize > 100 {
                pageSize = 100
        }
        return page, pageSize
}

// --- Email verification + password reset handlers ---

// SendVerification handles POST /auth/send-verification. Requires auth. Sends
// a fresh email-verification link to the authenticated user's email address.
func (h *Handler) SendVerification(c *gin.Context) {
        if err := h.svc.RequestEmailVerification(c.Request.Context(), middleware.UserID(c)); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, gin.H{"sent": true})
}

// VerifyEmail handles POST /auth/verify-email. Public (the user clicks the email link). Body: {"token": "..."}.
func (h *Handler) VerifyEmail(c *gin.Context) {
        var req dto.VerifyEmailRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if err := h.svc.ConfirmEmailVerification(c.Request.Context(), req.Token); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, dto.VerifyEmailResponse{Verified: true})
}

// ForgotPassword handles POST /auth/forgot-password. Public. Always returns
// 200 (anti-enumeration) regardless of whether the email exists.
func (h *Handler) ForgotPassword(c *gin.Context) {
        var req dto.ForgotPasswordRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if err := h.svc.RequestPasswordReset(c.Request.Context(), req.Email); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, dto.ForgotPasswordResponse{
                Sent:    true,
                Message: "if the email is registered and verified, a reset link has been sent",
        })
}

// ResetPassword handles POST /auth/reset-password. Public. Body: {"token": "...", "new_password": "..."}.
func (h *Handler) ResetPassword(c *gin.Context) {
        var req dto.ResetPasswordRequest
        if err := c.ShouldBindJSON(&req); err != nil {
                utils.Error(c, utils.Wrap(err, http.StatusBadRequest, "invalid request body"))
                return
        }
        if err := h.svc.ResetPassword(c.Request.Context(), req.Token, req.NewPassword); err != nil {
                utils.Error(c, err)
                return
        }
        utils.OK(c, dto.ResetPasswordResponse{Reset: true})
}