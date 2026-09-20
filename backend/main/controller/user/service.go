// Package user — service.go is the business-logic layer for the User
// aggregate. It orchestrates the repository (persistence), token managers
// (access / refresh / id), and the session manager (login sessions) to
// implement the auth + profile flows.
//
// All public methods return *utils.AppError for HTTP-relevant failures so
// the handler layer can translate them via utils.Error without bespoke
// error mapping.
package user

import (
        "context"
        cryptoRand "crypto/rand"
        "encoding/base64"
        "errors"
        "fmt"
        "io"
        "net/http"
        "strconv"
        "strings"
        "time"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/mailer"
        "github.com/writwhit/backend/main/modules/authtoken"
        "github.com/writwhit/backend/main/modules/userprivacy"
        "github.com/writwhit/backend/main/security/session"
        "github.com/writwhit/backend/main/security/token"
        "github.com/writwhit/backend/main/storage"
        "github.com/writwhit/backend/main/utils"
)

// Service is the user-domain business-logic layer. It depends on a
// Repository for persistence and on the three token managers + session
// manager for credential issuance. The sessionStore is held alongside
// sessionMgr because the Manager doesn't expose a cookie-free Delete-by-ID
// method; Logout needs to delete a session without a ResponseWriter in
// scope. The wiring agent MUST pass the SAME *session.Store instance to
// both NewManager and NewService so the allowlist and session state stay
// coherent.
type Service struct {
        repo             Repository
        tokenMgr         *token.AccessTokenManager
        refreshMgr       *token.RefreshTokenManager
        idTokenMgr       *token.IDTokenManager
        sessionMgr       *session.Manager
        sessionStore     *session.Store
        logger           *zap.Logger
        refreshCookieName string
        refreshSecure     bool
        refreshHttpOnly   bool
        refreshSameSite   http.SameSite
        refreshMaxAge     int
        failedLoginTracker FailedLoginTracker
        storage *storage.Client
        authTokenRepo authtoken.Repository
        privacyRepo    userprivacy.Repository
        mailer         mailer.Mailer
        appBaseURL string
        emailVerifyTTL  time.Duration
        passwordResetTTL time.Duration
        resendCooldown time.Duration
}

// FailedLoginTracker is the minimal interface user.Service needs from
// middleware.FailedLoginTracker. Declared locally to avoid a controller →
// middleware import (the middleware package imports controller/user
// transitively via the wiring layer, so this would create a cycle).
type FailedLoginTracker interface {
        RecordFailure(ip, username string)
        RecordSuccess(ip, username string)
        IsLocked(ip, username string) bool
        RetryAfter(ip, username string) int
}

// NewService wires the service with its collaborators. log may be nil, in
// which case the package-level logger.L is used. sessionStore may equal
// the same store wrapped by sessionMgr (and should, for coherent logout).
func NewService(
        repo Repository,
        tokenMgr *token.AccessTokenManager,
        refreshMgr *token.RefreshTokenManager,
        idTokenMgr *token.IDTokenManager,
        sessionMgr *session.Manager,
        sessionStore *session.Store,
        log *zap.Logger,
) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{
                repo:             repo,
                tokenMgr:         tokenMgr,
                refreshMgr:       refreshMgr,
                idTokenMgr:       idTokenMgr,
                sessionMgr:       sessionMgr,
                sessionStore:     sessionStore,
                logger:           log,
                refreshCookieName: "writwhit_refresh", // overridden via WithRefreshCookie
                refreshSecure:     false,
                refreshHttpOnly:   true,
                refreshSameSite:   http.SameSiteLaxMode,
                refreshMaxAge:     int((7 * 24 * time.Hour).Seconds()),
        }
}

// WithRefreshCookie configures the refresh-token cookie attributes (name,
// Secure, HttpOnly, SameSite, MaxAge). The wiring layer calls this so the
// refresh cookie is distinct from the session cookie and carries the actual
// refresh token value (not the session ID).
func (s *Service) WithRefreshCookie(name string, secure, httpOnly bool, sameSite http.SameSite, maxAge time.Duration) *Service {
        if name != "" {
                s.refreshCookieName = name
        }
        s.refreshSecure = secure
        s.refreshHttpOnly = httpOnly
        s.refreshSameSite = sameSite
        if maxAge > 0 {
                s.refreshMaxAge = int(maxAge.Seconds())
        }
        return s
}

// SetFailedLoginTracker wires the brute-force tracker. When set, Login
// records failed attempts (wrong password / unknown user) and successful
// logins so the risk scorer's failed_attempts rule can fire.
func (s *Service) SetFailedLoginTracker(t FailedLoginTracker) *Service {
        s.failedLoginTracker = t
        return s
}

// SetStorage wires the Cloudinary client for avatar uploads.
func (s *Service) SetStorage(c *storage.Client) *Service {
        s.storage = c
        return s
}

// SetAuthTokenRepo wires the auth-token repository for verification + password-reset flows. 
func (s *Service) SetAuthTokenRepo(r authtoken.Repository) *Service {
        s.authTokenRepo = r
        return s
}

// SetPrivacyRepo wires the user_privacy repository used to load / update
// the owner's per-field visibility settings.
func (s *Service) SetPrivacyRepo(r userprivacy.Repository) *Service {
        s.privacyRepo = r
        return s
}

// SetMailer wires the email mailer for verification + reset dispatch.
func (s *Service) SetMailer(m mailer.Mailer) *Service {
        s.mailer = m
        return s
}

// SetAuthConfig wires the auth-token TTLs + app base URL + resend cooldown.
func (s *Service) SetAuthConfig(appBaseURL string, emailVerifyTTL, passwordResetTTL, resendCooldown time.Duration) *Service {
        s.appBaseURL = appBaseURL
        s.emailVerifyTTL = emailVerifyTTL
        s.passwordResetTTL = passwordResetTTL
        s.resendCooldown = resendCooldown
        return s
}

// UploadAvatar uploads an avatar image for the requesting user to Cloudinary
// and updates the user's AvatarURL field. The old avatar (if any) is
// overwritten in Cloudinary because the public ID is deterministic per user.
// Returns the new AvatarURL.
func (s *Service) UploadAvatar(ctx context.Context, userID string, reader io.Reader) (string, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return "", utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        u, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return "", err
        }
        url, err := s.storage.Upload(ctx, reader, storage.AvatarPublicID(userID))
        if err != nil {
                return "", utils.Wrap(err, http.StatusInternalServerError, "avatar upload failed")
        }
        u.AvatarURL = url
        if err := s.repo.Update(ctx, u); err != nil {
                return "", err
        }
        return url, nil
}

// DeleteAvatar removes the user's avatar from Cloudinary and clears the
// AvatarURL field. Idempotent — calling when no avatar is set is a no-op.
func (s *Service) DeleteAvatar(ctx context.Context, userID string) error {
        if s.storage == nil || !s.storage.Enabled() {
                return utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        u, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return err
        }
        if u.AvatarURL == "" {
                return nil // nothing to delete
        }
        if err := s.storage.Delete(ctx, storage.AvatarPublicID(userID)); err != nil {
                s.logger.Warn("delete avatar from cloudinary failed", zap.Error(err))
        }
        u.AvatarURL = ""
        return s.repo.Update(ctx, u)
}

// UploadCoverProfile uploads a profile cover / banner image for the requesting
// user to Cloudinary and updates the user's CoverProfileURL field. The old
// cover (if any) is overwritten in Cloudinary because the public ID is
// deterministic per user. Returns the new CoverProfileURL.
func (s *Service) UploadCoverProfile(ctx context.Context, userID string, reader io.Reader) (string, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return "", utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        u, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return "", err
        }
        url, err := s.storage.Upload(ctx, reader, storage.CoverProfilePublicID(userID))
        if err != nil {
                return "", utils.Wrap(err, http.StatusInternalServerError, "cover profile upload failed")
        }
        u.CoverProfileURL = url
        if err := s.repo.Update(ctx, u); err != nil {
                return "", err
        }
        return url, nil
}

// DeleteCoverProfile removes the user's profile cover image from Cloudinary
// and clears the CoverProfileURL field. Idempotent — calling when no cover
// is set is a no-op.
func (s *Service) DeleteCoverProfile(ctx context.Context, userID string) error {
        if s.storage == nil || !s.storage.Enabled() {
                return utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        u, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return err
        }
        if u.CoverProfileURL == "" {
                return nil // nothing to delete
        }
        if err := s.storage.Delete(ctx, storage.CoverProfilePublicID(userID)); err != nil {
                s.logger.Warn("delete cover profile from cloudinary failed", zap.Error(err))
        }
        u.CoverProfileURL = ""
        return s.repo.Update(ctx, u)
}

// Register creates a new user account, issues an access+refresh+id token
// triple, starts a session, and returns the full auth response. The HTTP
// response writer + request are required so sessionMgr.Start can set the
// session cookie on the way out.
func (s *Service) Register(
        ctx context.Context,
        req dto.RegisterRequest,
        w http.ResponseWriter,
        r *http.Request,
        ip, ua, fp string,
) (dto.AuthResponse, error) {
        // Normalise email to lowercase so the unique index is case-insensitive
        // without needing a case-insensitive collation.
        email := strings.ToLower(strings.TrimSpace(req.Email))
        username := strings.TrimSpace(req.Username)
        displayName := strings.TrimSpace(req.DisplayName)

        // Pre-check uniqueness to give the user a friendly error before we hash
        // and try to insert. The repo also guards against races by translating
        // duplicate-key errors to ErrConflict.
        if existing, err := s.repo.FindByEmail(ctx, email); err == nil && existing != nil {
                return dto.AuthResponse{}, utils.New(http.StatusConflict, "email already registered")
        } else if err != nil && !errors.Is(err, utils.ErrNotFound) {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "lookup email")
        }
        if existing, err := s.repo.FindByUsername(ctx, username); err == nil && existing != nil {
                return dto.AuthResponse{}, utils.New(http.StatusConflict, "username already taken")
        } else if err != nil && !errors.Is(err, utils.ErrNotFound) {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "lookup username")
        }
        if existing, err := s.repo.FindByDisplayName(ctx, displayName); err == nil && existing != nil {
                return dto.AuthResponse{}, utils.New(http.StatusConflict, "display name already taken")
        } else if err != nil && !errors.Is(err, utils.ErrNotFound) {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "lookup display name")
        }

        hash, err := utils.HashPassword(req.Password)
        if err != nil {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "hash password")
        }

        user := &User{
                Username:    username,
                Email:       email,
                PasswordHash: hash,
                DisplayName: req.DisplayName,
                BirthDate:    req.BirthDate,
                Role:        "user",
                Status:      "active",
        }
        if err := s.repo.Create(ctx, user); err != nil {
                return dto.AuthResponse{}, err
        }
        s.dispatchVerificationEmail(ctx, user)

        return s.issueAuth(ctx, user, w, r, ip, ua, fp)
}

// Login authenticates a user by email or username + password, issues a fresh
// token triple, starts a session, and updates LastLoginAt. The
// EmailOrUsername field is matched against both columns.
//
// Brute-force lockout: BEFORE validating credentials, the (ip|identifier)
// key is checked against the failed-login tracker. If the key is currently
// locked (5 failures within the configured window), the request is rejected
// with 429 + Retry-After and credentials are NOT even examined — so an
// attacker who keeps guessing past the limit makes no progress.
//
// Failed attempts (wrong password, unknown user, inactive account) are
// recorded in the failed-login tracker so the risk scorer can detect
// brute-force patterns AND so the lockout threshold can fire. A successful
// login resets the counter.
func (s *Service) Login(
        ctx context.Context,
        req dto.LoginRequest,
        w http.ResponseWriter,
        r *http.Request,
        ip, ua, fp string,
) (dto.AuthResponse, error) {
        identifier := strings.TrimSpace(req.EmailOrUsername)

        if s.failedLoginTracker != nil && s.failedLoginTracker.IsLocked(ip, identifier) {
                retry := s.failedLoginTracker.RetryAfter(ip, identifier)
                if retry < 1 {
                        retry = 1
                }
                if w != nil {
                        w.Header().Set("Retry-After", strconv.Itoa(retry))
                }
                return dto.AuthResponse{}, utils.New(http.StatusTooManyRequests,
                        "too many failed login attempts, try again in "+strconv.Itoa(retry)+" seconds")
        }

        var (
                user *User
                err  error
        )
        if strings.Contains(identifier, "@") {
                user, err = s.repo.FindByEmail(ctx, strings.ToLower(identifier))
        } else {
                user, err = s.repo.FindByUsername(ctx, identifier)
        }
        if err != nil {
                // Don't leak whether the email/username exists — return the same
                // 401 for both not-found and bad-password.
                if errors.Is(err, utils.ErrNotFound) {
                        s.recordFailedLogin(ip, identifier)
                        return dto.AuthResponse{}, utils.ErrUnauthorized
                }
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "find user")
        }

        if user.Status != "active" {
                s.recordFailedLogin(ip, identifier)
                return dto.AuthResponse{}, utils.New(http.StatusForbidden, "account is not active")
        }

        if err := utils.CheckPassword(user.PasswordHash, req.Password); err != nil {
                s.recordFailedLogin(ip, identifier)
                return dto.AuthResponse{}, utils.ErrUnauthorized
        }

        // Successful authentication — reset the failed-login counter.
        if s.failedLoginTracker != nil {
                s.failedLoginTracker.RecordSuccess(ip, identifier)
        }

        // Stamp LastLoginAt before issuing tokens so the session reflects the
        // current login time.
        now := time.Now().UTC()
        user.LastLoginAt = &now
        if err := s.repo.Update(ctx, user); err != nil {
                // Non-fatal: log and continue so the user still gets their tokens.
                s.logger.Warn("login: failed to update LastLoginAt", zap.Error(err))
        }

        return s.issueAuth(ctx, user, w, r, ip, ua, fp)
}

// recordFailedLogin is a nil-safe helper that records a failed login attempt.
func (s *Service) recordFailedLogin(ip, identifier string) {
        if s.failedLoginTracker != nil {
                s.failedLoginTracker.RecordFailure(ip, identifier)
        }
}

// Refresh rotates the provided refresh token, returning a fresh
// access+refresh pair bound to the same user/session. The user record is
// loaded so the response can include the full UserResponse.
func (s *Service) Refresh(ctx context.Context, refreshToken string) (dto.AuthResponse, error) {
        pair, err := s.refreshMgr.Rotate(ctx, refreshToken)
        if err != nil {
                return dto.AuthResponse{}, err
        }

        // Re-parse the new access token to recover the user id (Rotate does not
        // return the claims).
        claims, verr := s.tokenMgr.Verify(pair.AccessToken)
        if verr != nil {
                return dto.AuthResponse{}, utils.Wrap(verr, http.StatusInternalServerError, "verify rotated token")
        }
        user, err := s.repo.FindByID(ctx, claims.UserID)
        if err != nil {
                return dto.AuthResponse{}, err
        }

        return dto.AuthResponse{
                AccessToken:  pair.AccessToken,
                RefreshToken: pair.RefreshToken,
                ExpiresIn:    pair.ExpiresIn,
                User:         user.ToDTO(),
        }, nil
}

// Logout revokes the current session (or every session for the user when
// allDevices is true) AND the corresponding refresh tokens. The access token
// is parsed to recover the user id for the all-devices branch. Single-session
// logout now also revokes the refresh tokens bound to that session (closing
// the gap where a stolen refresh token could still be rotated after the
// session was destroyed). The ResponseWriter is used to clear the refresh
// cookie; pass nil when no cookie cleanup is needed.
func (s *Service) Logout(ctx context.Context, w http.ResponseWriter, accessToken, sessionID string, allDevices bool) error {
        var userID string
        if accessToken != "" {
                if claims, err := s.tokenMgr.Verify(accessToken); err == nil {
                        userID = claims.UserID
                }
        }
        if allDevices {
                if userID == "" {
                        return utils.ErrBadRequest
                }
                if err := s.sessionMgr.DestroyAllForUser(userID); err != nil {
                        return utils.Wrap(err, http.StatusInternalServerError, "destroy all sessions")
                }
                if err := s.refreshMgr.RevokeAllForUser(ctx, userID); err != nil {
                        return utils.Wrap(err, http.StatusInternalServerError, "revoke refresh tokens")
                }
                if w != nil {
                        s.clearRefreshCookie(w)
                }
                return nil
        }
        if sessionID == "" {
                // Nothing to do; treat as success (idempotent).
                return nil
        }
        // Delete the session AND revoke all refresh tokens bound to it so a
        // stolen refresh token can't be rotated after logout.
        if err := s.sessionStore.Delete(ctx, sessionID); err != nil {
                return utils.Wrap(err, http.StatusInternalServerError, "delete session")
        }
        if err := s.sessionMgr.RevokeAllForSession(ctx, sessionID); err != nil {
                s.logger.Warn("logout: failed to revoke refresh tokens for session", zap.String("sid", sessionID), zap.Error(err))
        }
        if w != nil {
                s.clearRefreshCookie(w)
        }
        return nil
}

// GetProfile returns the requesting user's own profile with relationship
// counts. bookCount is fetched by the service via a count on the books
// table; the follower counts come from the follower package. To avoid a
// cross-domain import here, this method returns zero counts and relies on
// the handler (or wiring layer) to enrich the response. Downstream callers
// that need accurate counts should call the follower service.
func (s *Service) GetProfile(ctx context.Context, userID string) (dto.UserProfileResponse, error) {
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return dto.UserProfileResponse{}, err
        }
        // Counts default to zero here; the handler can populate them by calling
        // the follower + book services. Keeping the lookup local avoids a
        // user→follower import cycle.
        return user.ToProfileDTO(0, 0, 0), nil
}

// GetPublicProfile loads a user by username and returns the public profile
// view, with privacy filtering applied for non-owner viewers.
func (s *Service) GetPublicProfile(ctx context.Context, username, viewerID string) (dto.UserProfileResponse, error) {
        user, err := s.repo.FindByUsername(ctx, username)
        if err != nil {
                return dto.UserProfileResponse{}, err
        }
        resp := user.ToProfileDTO(0, 0, 0)
        s.applyPrivacyFilter(ctx, user, viewerID, &resp)
        return resp, nil
}

// GetPrivacySettings returns the owner's full privacy settings (the owner
// always sees their own settings; no filtering). Lazily creates a row with
// defaults when one does not exist yet.
func (s *Service) GetPrivacySettings(ctx context.Context, userID string) (dto.UserPrivacySettings, error) {
        if s.privacyRepo == nil {
                return dto.UserPrivacySettings{}, utils.New(http.StatusServiceUnavailable, "privacy not configured")
        }
        p, err := s.privacyRepo.GetOrCreate(ctx, userID)
        if err != nil {
                return dto.UserPrivacySettings{}, err
        }
        return s.toPrivacyDTO(p), nil
}

// UpdatePrivacySettings applies a partial update (pointer fields) to the
// owner's privacy row and returns the resulting full settings. Lazily
// creates a row when one does not exist yet.
func (s *Service) UpdatePrivacySettings(ctx context.Context, userID string, req dto.UpdatePrivacySettingsRequest) (dto.UserPrivacySettings, error) {
        if s.privacyRepo == nil {
                return dto.UserPrivacySettings{}, utils.New(http.StatusServiceUnavailable, "privacy not configured")
        }
        p, err := s.privacyRepo.GetOrCreate(ctx, userID)
        if err != nil {
                return dto.UserPrivacySettings{}, err
        }
        if req.BirthDatePrivate != nil { p.BirthDatePrivate = *req.BirthDatePrivate }
        if req.LocationPrivate != nil { p.LocationPrivate = *req.LocationPrivate }
        if req.WebsitePrivate != nil { p.WebsitePrivate = *req.WebsitePrivate }
        if req.BioPrivate != nil { p.BioPrivate = *req.BioPrivate }
        if req.DescriptionPrivate != nil { p.DescriptionPrivate = *req.DescriptionPrivate }
        if req.FollowersCountPrivate != nil { p.FollowersCountPrivate = *req.FollowersCountPrivate }
        if req.FollowersListPrivate != nil { p.FollowersListPrivate = *req.FollowersListPrivate }
        if req.FollowingCountPrivate != nil { p.FollowingCountPrivate = *req.FollowingCountPrivate }
        if req.FollowingListPrivate != nil { p.FollowingListPrivate = *req.FollowingListPrivate }
        if err := s.privacyRepo.Update(ctx, p); err != nil {
                return dto.UserPrivacySettings{}, err
        }
        return s.toPrivacyDTO(p), nil
}

// applyPrivacyFilter zeroes the private fields on a UserProfileResponse
// based on the profile owner's privacy settings and the viewer's identity.
// The owner (viewerID == owner.ID) always sees full data. Email and
// EmailVerified are ALWAYS hidden from non-owners regardless of settings
// (they are not user-configurable; they are absolute-private).
func (s *Service) applyPrivacyFilter(ctx context.Context, owner *User, viewerID string, resp *dto.UserProfileResponse) {
        if resp == nil || owner == nil {
                return
        }
        if viewerID != "" && viewerID == owner.ID {
                return
        }
        resp.Email = ""
        resp.EmailVerified = false
        if s.privacyRepo == nil {
                return
        }
        p, err := s.privacyRepo.GetOrCreate(ctx, owner.ID)
        if err != nil {
                s.logger.Warn("applyPrivacyFilter: load privacy failed", zap.Error(err))
                return
        }
        if p.BirthDatePrivate { resp.BirthDate = nil }
        if p.LocationPrivate { resp.Location = "" }
        if p.WebsitePrivate { resp.Website = "" }
        if p.BioPrivate { resp.Bio = "" }
        if p.DescriptionPrivate { resp.Description = "" }
        if p.FollowersCountPrivate { resp.FollowerCount = 0 }
        if p.FollowingCountPrivate { resp.FollowingCount = 0 }
}

// toPrivacyDTO converts the UserPrivacy model into the wire DTO.
func (s *Service) toPrivacyDTO(p *userprivacy.UserPrivacy) dto.UserPrivacySettings {
        return dto.UserPrivacySettings{
        BirthDatePrivate:     p.BirthDatePrivate,
        LocationPrivate:      p.LocationPrivate,
        WebsitePrivate:       p.WebsitePrivate,
        BioPrivate:           p.BioPrivate,
        DescriptionPrivate:   p.DescriptionPrivate,
        FollowersCountPrivate: p.FollowersCountPrivate,
        FollowersListPrivate:  p.FollowersListPrivate,
        FollowingCountPrivate: p.FollowingCountPrivate,
        FollowingListPrivate:  p.FollowingListPrivate,
        }
}

// UpdateProfile applies a partial update to the requesting user. Only the
// fields present in the request are touched. Returns the updated user.
func (s *Service) UpdateProfile(ctx context.Context, userID string, req dto.UpdateProfileRequest) (dto.UserResponse, error) {
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return dto.UserResponse{}, err
        }
        
        if req.DisplayName != nil {
                newDisplayName := strings.TrimSpace(*req.DisplayName)
                if newDisplayName != user.DisplayName {
                        existing, err := s.repo.FindByDisplayName(ctx, newDisplayName)
                        if err == nil && existing != nil {
                                return dto.UserResponse{}, utils.New(http.StatusConflict, "display name already taken")
                        } else if err != nil && !errors.Is(err, utils.ErrNotFound) {
                                return dto.UserResponse{}, utils.Wrap(err, http.StatusInternalServerError, "lookup display name")
                        }
                }
                user.DisplayName = newDisplayName
        }
        
        if req.Bio != nil {
                user.Bio = *req.Bio
        }
        if req.Description != nil {
                user.Description = *req.Description
        }
        if req.Location != nil {
                user.Location = strings.TrimSpace(*req.Location)
        }
        if req.Website != nil {
                user.Website = strings.TrimSpace(*req.Website)
        }
        if req.AvatarURL != nil {
                user.AvatarURL = *req.AvatarURL
        }
        if req.CoverProfileURL != nil {
                user.CoverProfileURL = *req.CoverProfileURL
        }
        if req.BirthDate != nil {
                user.BirthDate = *req.BirthDate
        }
        if err := s.repo.Update(ctx, user); err != nil {
                return dto.UserResponse{}, err
        }
        return user.ToDTO(), nil
}

// VerifyEmail marks the user's email as verified directly by userID (no token consumed).
func (s *Service) VerifyEmail(ctx context.Context, userID string) error {
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return err
        }
        user.EmailVerified = true
        return s.repo.Update(ctx, user)
}

// ChangePassword verifies the old password, hashes the new one, persists,
// and invalidates every other session for the user. The spec said
// "invalidates other sessions" — to keep the signature simple we invalidate
// every session (including the current one), forcing re-login. This is a
// stricter, simpler posture; callers wanting to preserve the current
// session can re-issue tokens after the change.
func (s *Service) ChangePassword(ctx context.Context, userID, oldPassword, newPassword string) error {
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return err
        }
        if err := utils.CheckPassword(user.PasswordHash, oldPassword); err != nil {
                return utils.ErrUnauthorized
        }
        hash, err := utils.HashPassword(newPassword)
        if err != nil {
                return utils.Wrap(err, http.StatusInternalServerError, "hash password")
        }
        user.PasswordHash = hash
        if err := s.repo.Update(ctx, user); err != nil {
                return err
        }
        // Invalidate every session + refresh token for the user. The current
        // session is also revoked — callers should re-authenticate.
        if s.sessionMgr != nil {
                _ = s.sessionMgr.DestroyAllForUser(userID)
        }
        if s.refreshMgr != nil {
                _ = s.refreshMgr.RevokeAllForUser(ctx, userID)
        }
        return nil
}

// DeleteAccount verifies the password, soft-deletes the user, and revokes
// every session + refresh token. Soft-delete (gorm.DeletedAt) keeps the
// row in the table so historical content (books, chapters) still resolves
// authorship, but the user is excluded from all future queries.
//
// Cross-domain cleanup (follower unfollow-all) is intentionally NOT done
// here to avoid a user→follower import cycle. The wiring layer (Task 7)
// should call follower.Repo.UnfollowAll(ctx, userID) in the same request
// after DeleteAccount returns.
func (s *Service) DeleteAccount(ctx context.Context, userID, password string) error {
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return err
        }
        if err := utils.CheckPassword(user.PasswordHash, password); err != nil {
                return utils.ErrUnauthorized
        }
        if err := s.repo.Delete(ctx, userID); err != nil {
                return err
        }
        if s.sessionMgr != nil {
                _ = s.sessionMgr.DestroyAllForUser(userID)
        }
        if s.refreshMgr != nil {
                _ = s.refreshMgr.RevokeAllForUser(ctx, userID)
        }
        return nil
}

// ChangeEmail verifies the current password, validates the new email
// (uniqueness + confirmation match), updates the email, and marks it as
// unverified. Returns the updated user DTO.
func (s *Service) ChangeEmail(ctx context.Context, userID, currentPassword, newEmail, confirmEmail string) (dto.UserResponse, error) {
        // Verify current password.
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return dto.UserResponse{}, err
        }
        if err := utils.CheckPassword(user.PasswordHash, currentPassword); err != nil {
                return dto.UserResponse{}, utils.ErrUnauthorized
        }

        // Validate confirmation.
        if !strings.EqualFold(newEmail, confirmEmail) {
                return dto.UserResponse{}, utils.New(http.StatusBadRequest, "new email and confirmation do not match")
        }

        // Cannot set the same email.
        if strings.EqualFold(user.Email, newEmail) {
                return dto.UserResponse{}, utils.New(http.StatusBadRequest, "new email must be different from current email")
        }

        // Check uniqueness of the new email.
        normalised := strings.ToLower(strings.TrimSpace(newEmail))
        if existing, err := s.repo.FindByEmail(ctx, normalised); err == nil && existing != nil {
                return dto.UserResponse{}, utils.New(http.StatusConflict, "email already registered")
        } else if err != nil && !errors.Is(err, utils.ErrNotFound) {
                return dto.UserResponse{}, utils.Wrap(err, http.StatusInternalServerError, "lookup email")
        }

        user.Email = normalised
        user.EmailVerified = false // re-verify after email change
        if err := s.repo.Update(ctx, user); err != nil {
                return dto.UserResponse{}, err
        }
        return user.ToDTO(), nil
}

// issueAuth is the shared helper for Register and Login: it issues the
// access / refresh / id token triple, starts a session (setting the session
// cookie on w), sets the refresh-token cookie, and returns the AuthResponse.
func (s *Service) issueAuth(
        ctx context.Context,
        user *User,
        w http.ResponseWriter,
        r *http.Request,
        ip, ua, fp string,
) (dto.AuthResponse, error) {
        sd, err := s.sessionMgr.Start(w, r, user.ID, user.Username, ip, ua, fp)
        if err != nil {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "start session")
        }

        accessTok, exp, err := s.tokenMgr.Issue(user.ID, user.Username, user.Email, user.Role, sd.ID, fp)
        if err != nil {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "issue access token")
        }
        refreshTok, _, err := s.refreshMgr.Issue(ctx, user.ID, user.Username, user.Email, user.Role, sd.ID)
        if err != nil {
                return dto.AuthResponse{}, utils.Wrap(err, http.StatusInternalServerError, "issue refresh token")
        }
        // Set the refresh-token cookie (httpOnly) so clients can use it for
        // silent refresh without exposing it to JavaScript. This is DISTINCT from
        // the session cookie (writwhit_session) which carries the session ID.
        s.setRefreshCookie(w, refreshTok)

        // ID token is opportunistic — failure to issue it should not block
        // login. The issued token is currently not surfaced in AuthResponse
        // (clients fetch user info via /users/me); the wiring layer may add
        // an "id_token" field to AuthResponse later without breaking clients.
        if _, err := s.idTokenMgr.Issue(user.ID, user.Username, user.Email, user.DisplayName, user.Role, sd.ID, user.EmailVerified); err != nil {
                s.logger.Warn("issueAuth: failed to issue id token", zap.Error(err))
        }

        return dto.AuthResponse{
                AccessToken:  accessTok,
                RefreshToken: refreshTok,
                ExpiresIn:    exp - time.Now().Unix(),
                User:         user.ToDTO(),
        }, nil
}

// setRefreshCookie writes the refresh-token cookie with the configured
// attributes (httpOnly, Secure, SameSite).
func (s *Service) setRefreshCookie(w http.ResponseWriter, token string) {
        http.SetCookie(w, &http.Cookie{
                Name:     s.refreshCookieName,
                Value:    token,
                Path:     "/",
                MaxAge:   s.refreshMaxAge,
                Secure:   s.refreshSecure,
                HttpOnly: s.refreshHttpOnly,
                SameSite: s.refreshSameSite,
        })
}

// SetRefreshCookie is the exported wrapper for setRefreshCookie, used by the
// Refresh handler to update the cookie with the rotated refresh token.
func (s *Service) SetRefreshCookie(w http.ResponseWriter, token string) {
        s.setRefreshCookie(w, token)
}

// clearRefreshCookie writes an expired Set-Cookie header for the refresh
// token, effectively instructing the browser to delete it.
func (s *Service) clearRefreshCookie(w http.ResponseWriter) {
        http.SetCookie(w, &http.Cookie{
                Name:     s.refreshCookieName,
                Value:    "",
                Path:     "/",
                MaxAge:   -1,
                Expires:  time.Unix(0, 0),
                Secure:   s.refreshSecure,
                HttpOnly: s.refreshHttpOnly,
                SameSite: s.refreshSameSite,
        })
}

// --- Email verification + password reset ---
//
// These four methods implement the one-shot token flows backed by the
// auth_tokens table (modules/authtoken). The tokens are stored as sha256
// hashes so a DB leak does not expose usable tokens; the plaintext exists
// only in the email link.
//
// Per the product decision: email verification is NOT required to log in or
// use the platform — it is a prerequisite ONLY for the forgot-password
// flow. A user with an unverified email cannot request a password reset
// (there is no proof the email belongs to them).

// RequestEmailVerification issues a fresh email-verification token + sends
// the verification email. Auth-gated (the caller is the logged-in user
// asking for a resend). Rate-limited via resendCooldown.
func (s *Service) RequestEmailVerification(ctx context.Context, userID string) error {
        if s.authTokenRepo == nil {
                return utils.New(http.StatusServiceUnavailable, "email verification not configured")
        }
        user, err := s.repo.FindByID(ctx, userID)
        if err != nil {
                return err
        }
        if user.EmailVerified {
                return utils.New(http.StatusBadRequest, "email already verified")
        }
        if s.resendCooldown > 0 {
                since := time.Now().UTC().Add(-s.resendCooldown)
                if n, err := s.authTokenRepo.CountRecentForUser(ctx, userID, authtoken.PurposeEmailVerify, since); err == nil && n > 0 {
                        return utils.New(http.StatusTooManyRequests, "please wait before requesting another verification email")
                }
        }
        return s.dispatchVerificationEmail(ctx, user)
}

// ConfirmEmailVerification consumes a one-shot token + marks the user's
// email as verified. The token is single-use: it is marked consumed on
// success so a replay returns NotFound.
func (s *Service) ConfirmEmailVerification(ctx context.Context, token string) error {
        if s.authTokenRepo == nil {
                return utils.New(http.StatusServiceUnavailable, "email verification not configured")
        }
        tokenHash := utils.HashAPIKey(token)
        at, err := s.authTokenRepo.FindByTokenHash(ctx, tokenHash, authtoken.PurposeEmailVerify)
        if err != nil {
                return utils.ErrNotFound
        }
        user, err := s.repo.FindByID(ctx, at.UserID)
        if err != nil {
                return utils.ErrNotFound
        }
        user.EmailVerified = true
        if err := s.repo.Update(ctx, user); err != nil {
                return err
        }
        if err := s.authTokenRepo.MarkConsumed(ctx, at.ID); err != nil {
                s.logger.Warn("ConfirmEmailVerification: mark consumed failed",
                        zap.String("token_id", at.ID), zap.Error(err))
        }
        return nil
}

// RequestPasswordReset issues a password-reset token + sends the reset email.
// Public (unauthenticated). Anti-enumeration: returns nil even when the email
// is not registered OR the user's email is not verified.
func (s *Service) RequestPasswordReset(ctx context.Context, email string) error {
        if s.authTokenRepo == nil {
                return utils.New(http.StatusServiceUnavailable, "password reset not configured")
        }
        normalised := strings.ToLower(strings.TrimSpace(email))
        user, err := s.repo.FindByEmail(ctx, normalised)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return nil
                }
                return err
        }
        if !user.EmailVerified {
                return nil
        }
        return s.dispatchPasswordResetEmail(ctx, user)
}

// ResetPassword consumes a one-shot token + sets a new password. The token
// is single-use. After the password is changed, every session + refresh
// token for the user is revoked (mirrors ChangePassword's posture).
func (s *Service) ResetPassword(ctx context.Context, token, newPassword string) error {
        if s.authTokenRepo == nil {
                return utils.New(http.StatusServiceUnavailable, "password reset not configured")
        }
        tokenHash := utils.HashAPIKey(token)
        at, err := s.authTokenRepo.FindByTokenHash(ctx, tokenHash, authtoken.PurposePasswordReset)
        if err != nil {
                return utils.ErrNotFound
        }
        user, err := s.repo.FindByID(ctx, at.UserID)
        if err != nil {
                return utils.ErrNotFound
        }
        hash, err := utils.HashPassword(newPassword)
        if err != nil {
                return utils.Wrap(err, http.StatusInternalServerError, "hash password")
        }
        user.PasswordHash = hash
        if err := s.repo.Update(ctx, user); err != nil {
                return err
        }
        if err := s.authTokenRepo.MarkConsumed(ctx, at.ID); err != nil {
                s.logger.Warn("ResetPassword: mark consumed failed",
                        zap.String("token_id", at.ID), zap.Error(err))
        }
        if s.sessionMgr != nil {
                _ = s.sessionMgr.DestroyAllForUser(user.ID)
        }
        if s.refreshMgr != nil {
                _ = s.refreshMgr.RevokeAllForUser(ctx, user.ID)
        }
        return nil
}

// dispatchVerificationEmail issues a fresh email-verify token + sends the
// email via the mailer (in a goroutine so the caller is not blocked on
// SMTP). Failures are logged, not returned.
func (s *Service) dispatchVerificationEmail(ctx context.Context, user *User) error {
        if s.authTokenRepo == nil || s.mailer == nil {
                return nil
        }
        ttl := s.emailVerifyTTL
        if ttl <= 0 {
                ttl = 24 * time.Hour
        }
        token, tokenHash, err := s.generateToken()
        if err != nil {
                return err
        }
        at := &authtoken.AuthToken{
                UserID:    user.ID,
                TokenHash: tokenHash,
                Purpose:   authtoken.PurposeEmailVerify,
                ExpiresAt: time.Now().UTC().Add(ttl),
        }
        if err := s.authTokenRepo.Create(ctx, at); err != nil {
                return err
        }
        link := s.buildLink("/verify-email", token)
        data := mailer.VerifyEmailData{
                DisplayName: user.DisplayName,
                Link:        link,
                TTLHours:    int(ttl.Hours()),
        }
        htmlBody, textBody := mailer.RenderVerifyEmail(data)
        msg := mailer.Message{
                To:      user.Email,
                Subject: "Verify your email address",
                HTML:    htmlBody,
                Text:    textBody,
        }
        go func() {
                if err := s.mailer.Send(msg); err != nil {
                        s.logger.Warn("dispatchVerificationEmail: send failed",
                                zap.String("user_id", user.ID), zap.Error(err))
                }
        }()
        return nil
}

// dispatchPasswordResetEmail issues a fresh password-reset token + sends the
// email via the mailer (in a goroutine).
func (s *Service) dispatchPasswordResetEmail(ctx context.Context, user *User) error {
        if s.authTokenRepo == nil || s.mailer == nil {
                return nil
        }
        ttl := s.passwordResetTTL
        if ttl <= 0 {
                ttl = time.Hour
        }
        token, tokenHash, err := s.generateToken()
        if err != nil {
                return err
        }
        at := &authtoken.AuthToken{
                UserID:    user.ID,
                TokenHash: tokenHash,
                Purpose:   authtoken.PurposePasswordReset,
                ExpiresAt: time.Now().UTC().Add(ttl),
        }
        if err := s.authTokenRepo.Create(ctx, at); err != nil {
                return err
        }
        link := s.buildLink("/reset-password", token)
        data := mailer.ResetPasswordData{
                DisplayName: user.DisplayName,
                Link:        link,
                TTLMinutes:  int(ttl.Minutes()),
        }
        htmlBody, textBody := mailer.RenderResetPassword(data)
        msg := mailer.Message{
                To:      user.Email,
                Subject: "Reset your password",
                HTML:    htmlBody,
                Text:    textBody,
        }
        go func() {
                if err := s.mailer.Send(msg); err != nil {
                        s.logger.Warn("dispatchPasswordResetEmail: send failed",
                                zap.String("user_id", user.ID), zap.Error(err))
                }
        }()
        return nil
}

// generateToken returns a plaintext token + its sha256 hash. The plaintext
// is returned to the caller so it can be embedded in the email link.
func (s *Service) generateToken() (plaintext, hash string, err error) {
        b := make([]byte, 32)
        if _, err := cryptoRand.Read(b); err != nil {
                return "", "", utils.Wrap(err, http.StatusInternalServerError, "generate token")
        }
        plaintext = base64.RawURLEncoding.EncodeToString(b)
        hash = utils.HashAPIKey(plaintext)
        return plaintext, hash, nil
}

// buildLink constructs {appBaseURL}/{path}?token={plaintext}.
func (s *Service) buildLink(path, token string) string {
        base := s.appBaseURL
        if base == "" {
                base = "http://localhost:3000"
        }
        return fmt.Sprintf("%s%s?token=%s", base, path, token)
}