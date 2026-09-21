// Package router — middleware.go installs the global Gin middleware chain.
// Per-route middleware (auth + session guard) is registered in routes.go on
// the auth-gated route group; the global chain installed here runs on every
// request regardless of route.
package router

import (
        "fmt"
        "net/http"
        "strings"
        "time"

        "github.com/gin-contrib/cors"
        "github.com/gin-gonic/gin"
        "github.com/google/uuid"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/security/fingerprint"
        "github.com/writwhit/backend/main/security/headers"
        "github.com/writwhit/backend/main/security/risk"
        "github.com/writwhit/backend/main/utils"
        "go.uber.org/zap"
)

// requestIDHeader is the inbound header honoured for request-id propagation.
const requestIDHeader = "X-Request-ID"

// healthPaths are skipped by the structured access logger to keep noise out
// of probe-driven logs.
var healthPaths = map[string]struct{}{
        "/health": {},
        "/ready":  {},
}

// RegisterMiddlewares installs the global middleware chain on r in the order
// documented in the package doc:
//
//  1. gin.Recovery() — capture panics → 500.
//  2. Request-ID injection (X-Request-ID propagation or fresh UUIDv4).
//  3. Recommendation cookies (timezone + locale + locale_default).
//  4. Structured access logger (zap) — skips health probes.
//  5. CORS (gin-contrib/cors, config-driven).
//  6. Security headers (OWASP baseline).
//  7. OptionalAuth.
//  9. Per-user rate limiter (env: RATE_LIMIT_PER_USER).
// 10. CSRF protection (double-submit cookie pattern).
// 11. Anti-bot + risk middleware (when cfg.Security.EnableAntiBot is true).
func RegisterMiddlewares(r *gin.Engine, deps *Deps) error {
        if r == nil {
                return fmt.Errorf("router: nil gin engine")
        }
        if deps == nil {
                return fmt.Errorf("router: nil deps")
        }

        // Cap how much of a multipart upload is buffered in RAM before gin spills it to disk. 
        r.MaxMultipartMemory = 8 << 20 // 8 MiB

        // Configure the global trusted-proxy list so ClientIP honours.
        middleware.SetTrustedProxies(deps.Cfg.Security.TrustedProxies)

        // 1. Panic recovery → 500.
        r.Use(gin.Recovery())

        // 2. Request-ID injection.
        r.Use(requestIDMiddleware())

        // 3. Recommendation cookies (timezone + locale + locale_default).
        r.Use(middleware.CookiesMiddleware())

        // 4. Structured access logger.
        r.Use(accessLoggerMiddleware(deps.Logger))

        // 5. CORS.
        corsConfig := headers.DefaultCORSConfig(deps.Cfg)
        r.Use(cors.New(corsConfig.ToGinOptions()))

        // 6. Security headers.
        r.Use(headers.DefaultSecurityHeaders().Apply())

        // 7. OptionalAuth.
        r.Use(deps.AuthMiddleware.OptionalAuth())

        // 8. Anonymous IP rate limiter.
        r.Use(deps.AnonRateLimiter.Middleware(middleware.AnonIPKeyFunc))

        // 9. Per-user rate limiter.
        r.Use(deps.UserRateLimiter.Middleware(middleware.UserKeyFunc))

        // 10. CSRF protection.
        r.Use(deps.CSRFMiddleware.Protect())

        // 11. Anti-bot + risk pipeline.
        if deps.Cfg.Security.EnableAntiBot {
                r.Use(antiBotMiddleware(deps))
        }

        return nil
}

// requestIDMiddleware honours an inbound X-Request-ID header; if absent it
// generates a fresh UUIDv4.
func requestIDMiddleware() gin.HandlerFunc {
        return func(c *gin.Context) {
                id := c.GetHeader(requestIDHeader)
                if id == "" {
                        id = uuid.NewString()
                }
                c.Set("trace_id", id)
                c.Header(requestIDHeader, id)
                ctx := logger.WithRequestID(c.Request.Context(), id)
                c.Request = c.Request.WithContext(ctx)
                c.Next()
        }
}

// accessLoggerMiddleware emits one structured log line per request via zap.
func accessLoggerMiddleware(log *zap.Logger) gin.HandlerFunc {
        var l *zap.Logger = log
        if l == nil {
                l = logger.L
        }
        return func(c *gin.Context) {
                start := time.Now()
                c.Next()
                latency := time.Since(start)

                if _, skip := healthPaths[c.Request.URL.Path]; skip {
                        return
                }

                fields := []zap.Field{
                        zap.String("method", c.Request.Method),
                        zap.String("path", c.Request.URL.Path),
                        zap.Int("status", c.Writer.Status()),
                        zap.Duration("latency", latency),
                        zap.String("ip", middleware.ClientIP(c)),
                        zap.Int("size", c.Writer.Size()),
                }
                if rid, ok := c.Get("trace_id"); ok {
                        if s, ok := rid.(string); ok && s != "" {
                                fields = append(fields, zap.String("request_id", s))
                        }
                }
                if l != nil {
                        l.Info("http", fields...)
                }
        }
}

// antiBotMiddleware wraps each request through the anti-bot detector and the
// risk checker.
func antiBotMiddleware(deps *Deps) gin.HandlerFunc {
        return func(c *gin.Context) {
                if deps == nil || deps.AntiBotDetector == nil || deps.RiskChecker == nil {
                        c.Next()
                        return
                }
                if _, skip := healthPaths[c.Request.URL.Path]; skip {
                        c.Next()
                        return
                }

                var fp *fingerprint.Fingerprint
                if deps.FpExtractor != nil {
                        if got, err := deps.FpExtractor.FromHeaders(c.Request.Header); err == nil {
                                fp = got
                        }
                }

                _ = deps.AntiBotDetector.IssueTokens(
                        c.Writer, c.Request, middleware.ClientIP(c), c.Request.UserAgent(),
                )

                result := deps.AntiBotDetector.Check(c.Request, fp, nil)
                if deps.AntiBotDetector.ShouldBlock(result) {
                        utils.Error(c, utils.New(http.StatusForbidden, "bot detection: blocked"))
                        c.Abort()
                        return
                }

                clientIP := middleware.ClientIP(c)
                var failedAttempts int
                if deps.FailedLoginTracker != nil {
                        failedAttempts = deps.FailedLoginTracker.Count(clientIP)
                }
                var requestCount int
                if deps.VelocityTracker != nil {
                        requestCount = deps.VelocityTracker.Record(clientIP)
                }
                decision := deps.RiskChecker.Check(risk.RiskContext{
                        IP:             clientIP,
                        UserAgent:      c.Request.UserAgent(),
                        Path:           c.Request.URL.Path,
                        Method:         c.Request.Method,
                        Fingerprint:    fp,
                        BotScore:       result.Score,
                        FailedAttempts: failedAttempts,
                        RequestCount:   requestCount,
                        BlockedIPs:     deps.Cfg.Security.BlockedIPs,
                        Time:           time.Now().UTC(),
                })
                switch decision.Action {
                case risk.RiskBlock:
                        utils.Error(c, utils.New(http.StatusForbidden, "risk: blocked"))
                        c.Abort()
                        return
                case risk.RiskChallenge:
                        c.Header("X-Challenge-Required", "true")
                        c.JSON(http.StatusForbidden, gin.H{
                                "code":    http.StatusForbidden,
                                "message": "challenge required",
                                "reasons": decision.Reasons,
                        })
                        c.Abort()
                        return
                case risk.RiskThrottle:
                        c.Header("Retry-After", "60")
                        c.Header("X-Risk-Reasons", strings.Join(decision.Reasons, ","))
                        utils.Error(c, utils.New(http.StatusTooManyRequests, "rate limited (risk throttle)"))
                        c.Abort()
                        return
                }
                c.Next()
        }
}