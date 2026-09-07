// Package router hosts the HTTP wiring layer: the Deps struct (every wired
// security-stack + storage component), the global middleware chain, the
// Repos/Handlers aggregates + their builders, the route table, and the
// cross-domain resolver adapters. Split across multiple files for
// readability:
//   - deps.go       — Deps struct + NewDeps constructor
//   - middleware.go — RegisterMiddlewares + middleware helpers
//   - repos.go      — Repos + Handlers aggregates + BuildRepos + BuildHandlers
//   - routes.go     — RegisterRoutes + wrapDeleteAccount + health/ready
//   - adapters.go   — cross-domain resolver adapter structs
//
// The app package (main/app) imports router to construct the gin engine and
// register routes during bootstrap. router does NOT import app — this keeps
// the dependency graph acyclic (app → router, never router → app).
package router

import (
        "fmt"
        "time"

        "github.com/writwhit/backend/main/config"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/mailer"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/security/anti_bot"
        "github.com/writwhit/backend/main/security/fingerprint"
        "github.com/writwhit/backend/main/security/risk"
        "github.com/writwhit/backend/main/security/session"
        "github.com/writwhit/backend/main/event"
        "github.com/writwhit/backend/main/security/token"
        "github.com/writwhit/backend/main/storage"
        "go.uber.org/zap"
)

// Deps bundles every wired dependency the rest of the application needs.
// Constructed once in NewDeps and passed by pointer to middleware / route
// registration / handler construction. The struct intentionally holds both
// the high-level "validator" / "manager" instances and the lower-level token
// managers they wrap, because user.NewService needs the lower-level
// managers directly.
type Deps struct {
        Cfg             *config.Config
        Logger          *zap.Logger
        SessionMgr      *session.Manager
        SessionStore    *session.Store
        SessionPolicy   *session.Policy
        TokenValidator  *token.Validator
        FpExtractor     *fingerprint.Extractor
        FpValidator     *fingerprint.Validator
        AntiBotDetector *anti_bot.Detector
        RiskChecker     *risk.Checker
        AnonRateLimiter *middleware.RateLimiter
        UserRateLimiter *middleware.RateLimiter
        CSRFMiddleware  *middleware.CSRFMiddleware
        JWTManager          *token.JWTManager
        AccessTokenManager *token.AccessTokenManager
        RefreshTokenManager *token.RefreshTokenManager
        IDTokenManager      *token.IDTokenManager
        AuthMiddleware *middleware.AuthMiddleware
        SessionGuard   *middleware.SessionGuard
        FailedLoginTracker *middleware.FailedLoginTracker
        VelocityTracker *risk.VelocityTracker
        Storage *storage.Client
        Mailer  mailer.Mailer
        EventBus *event.Bus
        EventPublisher *event.Publisher
}

// NewDeps constructs every security-stack component from cfg using config
// defaults. The same *session.Store instance is shared across the session
// Manager, the refresh-token manager and (transitively) user.NewService so
// the refresh-token allowlist and session state stay coherent.
func NewDeps(cfg *config.Config) (*Deps, error) {
        if cfg == nil {
                return nil, fmt.Errorf("router: nil config")
        }

        // 1. Token managers.
        jwtMgr := token.NewJWTManager(
                cfg.JWT.Secret,
                cfg.JWT.Issuer,
                cfg.JWT.AccessTokenTTL,
                cfg.JWT.RefreshTokenTTL,
        )

        // 2. Session store — shared by Manager, RefreshTokenManager and user.Service.
        store := session.NewStore(cfg.Session.MaxAge)

        accessMgr := token.NewAccessTokenManager(jwtMgr)
        refreshMgr := token.NewRefreshTokenManager(jwtMgr, store, accessMgr)
        idMgr := token.NewIDTokenManager(jwtMgr)
        validator := token.NewValidator(accessMgr, refreshMgr, idMgr)

        // 3. Session manager.
        sessionPolicy := &session.Policy{
                MaxSessionsPerUser:        cfg.Session.MaxSessionsPerUser,
                RequireFingerprintBinding: cfg.Session.RequireFingerprintBinding,
                IdleTimeout:               cfg.Session.IdleTimeout,
                AbsoluteTimeout:           cfg.Session.AbsoluteTimeout,
        }
        sessionMgr := session.NewManager(cfg, store).WithPolicy(sessionPolicy)

        // 4. Fingerprint extractor + validator.
        var fpExtractor *fingerprint.Extractor
        var fpValidator *fingerprint.Validator
        if cfg.Security.EnableFingerprint {
                fpExtractor = fingerprint.NewExtractor()
                fpValidator = fingerprint.NewValidator()
        }

        // 5. Anti-bot detector (ACW + CND + cookie tracker + behavioural sensor).
        acw := anti_bot.NewACWTokenValidator(cfg.JWT.ACWSecret)
        cnd := anti_bot.NewCNDSecToken(cfg.JWT.CNDSecret, 30*time.Minute)
        cookies := anti_bot.NewCookieTracker(24 * time.Hour)
        fpDetector := fingerprint.NewDetector()
        antiBotDetector := anti_bot.NewDetector(cfg, acw, cnd, cookies, fpDetector)

        // 6. Risk checker over the default scorer + policy.
        riskChecker := risk.NewChecker(risk.NewScorer(), risk.DefaultPolicy())

        // 7. Two-tier rate limiters.
        // AnonRateLimiter: per-IP bucket for anonymous requests.
        anonRPS := float64(cfg.Security.RateLimit.PerIPAnon) / 60.0
        anonBurst := cfg.Security.RateLimit.PerIPAnon * 2
        if anonBurst < 1 {
                anonBurst = 1
        }
        anonRateLimiter := middleware.NewRateLimiter(anonRPS, anonBurst)

        // UserRateLimiter: per-user-id bucket for authenticated requests.
        userRPS := float64(cfg.Security.RateLimit.PerUser) / 60.0
        userBurst := cfg.Security.RateLimit.PerUser * 2
        if userBurst < 1 {
                userBurst = 1
        }
        userRateLimiter := middleware.NewRateLimiter(userRPS, userBurst)

        // 8. CSRF middleware.
        csrfMW := middleware.NewCSRFMiddleware(cfg)

        // 9. Per-route middleware instances.
        authMW := middleware.NewAuthMiddleware(validator, sessionMgr)
        sessionGuard := middleware.NewSessionGuard(sessionMgr, sessionPolicy, fpExtractor, fpValidator)

        // 10. Failed-login tracker (per-IP risk signal + per-(ip|username) lockout).
        failedLoginTracker := middleware.NewFailedLoginTracker(
                cfg.Security.LoginLimit.Window,
                cfg.Security.LoginLimit.MaxAttempts,
                cfg.Security.LoginLimit.LockDuration,
        )

        // 11. Velocity tracker (1-min sliding window).
        velocityTracker := risk.NewVelocityTracker(1 * time.Minute)

        // 12. Cloudinary storage client (nil when credentials missing).
        storageClient, err := storage.New(storage.Config{
                CloudName:    cfg.Cloudinary.CloudName,
                APIKey:       cfg.Cloudinary.APIKey,
                APISecret:    cfg.Cloudinary.APISecret,
                FolderPrefix: cfg.Cloudinary.FolderPrefix,
        })
        if err != nil {
                return nil, fmt.Errorf("router: init storage: %w", err)
        }
        if storageClient == nil {
                logger.Info("cloudinary storage disabled (credentials missing)")
        } else {
                logger.Info("cloudinary storage enabled",
                        zap.String("cloud", cfg.Cloudinary.CloudName),
                        zap.String("folder", cfg.Cloudinary.FolderPrefix),
                )
        }

        // 13. Event bus + publisher (in-process pub/sub for engagement events).
        eventBus := event.NewBus(32)
        eventPublisher := event.NewPublisher(eventBus)

        // 14. Mailer (SMTP in production, noop in dev).
        var mailerClient mailer.Mailer
        if cfg.Mail.Enabled {
                mailerClient = mailer.NewSMTP(mailer.SMTPConfig{
                        Host:        cfg.Mail.Host,
                        Port:        cfg.Mail.Port,
                        Username:    cfg.Mail.Username,
                        Password:    cfg.Mail.Password,
                        FromAddress: cfg.Mail.FromAddress,
                        FromName:    cfg.Mail.FromName,
                        SkipTLS:     cfg.Mail.SkipTLS,
                })
                logger.Info("smtp mailer enabled",
                        zap.String("host", cfg.Mail.Host),
                        zap.Int("port", cfg.Mail.Port),
                        zap.String("from", cfg.Mail.FromAddress),
                )
        } else {
                mailerClient = mailer.NewNoop(mailer.NoopConfig{OutDir: cfg.Mail.NoopOutDir})
                noopMsg := "noop mailer enabled (MAIL_ENABLED=false) — emails logged to stdout"
                if cfg.Mail.NoopOutDir != "" {
                        noopMsg += " + " + cfg.Mail.NoopOutDir
                }
                logger.Info(noopMsg)
        }

        return &Deps{
                Cfg:                 cfg,
                Logger:              logger.L,
                SessionMgr:          sessionMgr,
                SessionStore:        store,
                SessionPolicy:       sessionPolicy,
                TokenValidator:      validator,
                FpExtractor:         fpExtractor,
                FpValidator:         fpValidator,
                AntiBotDetector:     antiBotDetector,
                RiskChecker:         riskChecker,
                AnonRateLimiter:     anonRateLimiter,
                UserRateLimiter:     userRateLimiter,
                CSRFMiddleware:      csrfMW,
                JWTManager:          jwtMgr,
                AccessTokenManager:  accessMgr,
                RefreshTokenManager: refreshMgr,
                IDTokenManager:      idMgr,
                AuthMiddleware:      authMW,
                SessionGuard:        sessionGuard,
                FailedLoginTracker:  failedLoginTracker,
                VelocityTracker:     velocityTracker,
                Storage:             storageClient,
                Mailer:              mailerClient,
                EventBus:            eventBus,
                EventPublisher:      eventPublisher,
        }, nil
}