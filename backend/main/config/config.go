// Package config holds environment-driven configuration for the writwhit
// backend. It exposes a single Load() entry point used by the bootstrap
// entry point (server/main.go) and a Default() constructor used by tests
// and tooling.
//
// Configuration sources (in priority order — higher wins):
//  1. Real environment variables exported in the shell.
//  2. The .env file at the backend root (loaded via github.com/joho/godotenv).
//  3. Hard-coded defaults from Default().
//
// The config struct is deliberately split into logical sections (Server,
// Database, JWT, Session, CORS, Security) so that future additions stay
// scoped. All durations are time.Duration; downstream callers must use
// strconv helpers to read numeric env values.
//
// Database configuration supports PostgreSQL.
// The DB_CONNECTION env var selects the driver:
//   - "pgsql" or "postgres"  → PostgreSQL (gorm.io/driver/postgres)
//
// PostgreSQL connection is assembled from the DB_HOST / DB_PORT /
// DB_DATABASE / DB_USERNAME / DB_PASSWORD / DB_SSLMODE env vars.
package config

import (
        "fmt"
        "os"
        "strconv"
        "strings"
        "time"

        "github.com/joho/godotenv"
)

// Config is the top-level configuration container consumed by app.New,
// database.Connect, logger.Init and the security middleware stack.
type Config struct {
        Server    ServerConfig
        Database  DatabaseConfig
        JWT       JWTConfig
        Session   SessionConfig
        CSRF      CSRFConfig
        CORS      CORSConfig
        Security  SecurityConfig
        Cloudinary CloudinaryConfig
        Mail      MailConfig
        Auth      AuthConfig
}

// CSRFConfig governs the CSRF double-submit token cookie lifetime. The cookie
// MaxAge mirrors Age so clients see the token expire uniformly. Override via
// the CSRF_AGE env var (Go time.ParseDuration syntax, e.g. "168h" = 7 days).
// When unset, Default() falls back to 168h.
type CSRFConfig struct {
        Age time.Duration
}

// ServerConfig governs the HTTP server.
type ServerConfig struct {
        Port         string
        ReadTimeout  time.Duration
        WriteTimeout time.Duration
        IdleTimeout  time.Duration
}

// DatabaseConfig governs GORM / connection pool tuning.
//
// The connection is assembled from the discrete fields
// (Host, Port, Database, Username, Password, SSLMode) via BuildDSN().
type DatabaseConfig struct {
        Driver string
        Host     string
        Port     int
        Database string
        Username string
        Password string
        SSLMode  string
        TimeZone string
        DSN string
        MaxOpenConns int
        MaxIdleConns int
        MaxLifetime  time.Duration
}

// BuildDSN constructs a PostgreSQL connection string from the discrete
// DatabaseConfig fields. Format follows lib/pq / pgx convention:
//
//      "host=%s port=%d user=%s password=%s dbname=%s sslmode=%s TimeZone=%s"
//
// Callers should use this only when DatabaseConfig.DSN is empty. When
// DatabaseConfig.DSN is non-empty (e.g. an explicit PG URL), it takes precedence.
func (d DatabaseConfig) BuildDSN() string {
        if d.DSN != "" {
                return d.DSN
        }
        sslMode := d.SSLMode
        if sslMode == "" {
                sslMode = "disable"
        }
        tz := d.TimeZone
        if tz == "" {
                tz = "UTC"
        }
        return fmt.Sprintf(
                "host=%s port=%d user=%s password=%s dbname=%s sslmode=%s TimeZone=%s",
                d.Host, d.Port, d.Username, d.Password, d.Database, sslMode, tz,
        )
}

// JWTConfig governs token signing and lifetimes.
//
// Security note: ACWSecret, CNDSecret and CSRFSecret are deliberately separate
// from Secret so that a compromise of one token type does not cascade to every
// other signed artifact. When left empty they fall back to Secret for backward
// compatibility, but production deployments SHOULD set distinct values.
type JWTConfig struct {
        Secret          string
        AccessTokenTTL  time.Duration
        RefreshTokenTTL time.Duration
        Issuer          string
        ACWSecret string
        CNDSecret string
        CSRFSecret string
}

// SessionConfig governs refresh-token cookie attributes.
type SessionConfig struct {
        CookieName string
        RefreshCookieName string
        MaxAge            time.Duration
        Secure            bool
        HttpOnly          bool
        SameSite          string
        MaxSessionsPerUser int
        RequireFingerprintBinding bool
        IdleTimeout time.Duration
        AbsoluteTimeout time.Duration
}

// CORSConfig governs the gin-contrib/cors middleware.
type CORSConfig struct {
        AllowOrigins []string
        AllowMethods []string
        AllowHeaders []string
}

// CloudinaryConfig governs media blob storage (user avatars, book covers,
// paragraph images). When CloudName / APIKey / APISecret are empty, the
// storage client is nil and upload endpoints return 503 Service Unavailable.
type CloudinaryConfig struct {
        CloudName    string
        APIKey       string
        APISecret    string
        FolderPrefix string // prepended to every public ID, e.g. "writwhit"
}

// MailConfig governs outbound email (verification + password-reset emails).
// When Enabled is false (the default), the wiring layer constructs a noop
// mailer that logs emails to stdout / files so the dev flow works without SMTP.
type MailConfig struct {
        Enabled bool
        Host string
        Port int
        Username string
        Password string
        FromAddress string
        FromName string
        SkipTLS bool
        NoopOutDir string
}

// AuthConfig governs the one-shot auth tokens (email verification + password
// reset) stored in the auth_tokens table.
type AuthConfig struct {
        EmailVerifyTokenTTL time.Duration
        PasswordResetTokenTTL time.Duration
        AppBaseURL string
        ResendCooldown time.Duration
        SweeperInterval time.Duration
}

// SecurityConfig toggles security middleware features.
type SecurityConfig struct {
        EnableAntiBot      bool
        EnableFingerprint  bool
        RateLimit RateLimitConfig
        LoginLimit LoginLimitConfig
        TrustedProxies []string
        BlockedIPs []string
        SessionSnapshotPath string
}

// RateLimitConfig governs the two-tier request rate limit. Both values are
// expressed in requests per minute and are converted to per-second token-bucket.
//
//   - PerUser   applies to authenticated requests (keyed by user_id, env:
//     RATE_LIMIT_PER_USER). Logged-in users share ONE bucket across every
//     device they log in from, which is the desired behaviour for abusive-
//     request protection (a user cannot bypass their limit by switching
//     devices / IPs).
//   - PerIPAnon applies to anonymous requests (keyed by client IP, env:
//     RATE_LIMIT_PER_IP_ANON). Anonymous users behind the same NAT / proxy
//     share one bucket — set TRUSTED_PROXIES so ClientIP resolves the real
//     upstream IP rather than the proxy's address.
type RateLimitConfig struct {
        PerUser   int
        PerIPAnon int
}

// LoginLimitConfig governs the failed-login brute-force lockout. The key is
// the COMPOSITE "ip|username" (or "ip|email") so an attacker cannot bypass
// the lock by switching IPs to hammer the same account, nor by switching
// accounts to hammer from the same IP — both axes are bounded.
//
// Workflow:
//  1. Each failed login (wrong password, unknown user, inactive account)
//     appends a timestamp to the (ip|username) bucket.
//  2. Entries older than Window are pruned (sliding window).
//  3. When the bucket reaches MaxAttempts entries within Window, the key is
//     locked for LockDuration. The attempts bucket is reset at lock time so
//     the user gets a fresh start after the lock expires.
//  4. While locked, ALL login attempts for that (ip|username) — even with
//     the correct password — are rejected with 429 + Retry-After.
//  5. A successful login before the lock clears the bucket.
type LoginLimitConfig struct {
        MaxAttempts int
        LockDuration time.Duration
        Window time.Duration
}

// Default returns a sane configuration used by tests and tooling. It does
// not read environment variables; callers wanting environment overrides must use Load().
func Default() *Config {
        return &Config{
                Server: ServerConfig{
                        Port:         ":8080",
                        ReadTimeout:  15 * time.Second,
                        WriteTimeout: 30 * time.Second,
                        IdleTimeout:  60 * time.Second,
                },
                Database: DatabaseConfig{
                        Driver:       "pgsql",
                        Host:         "127.0.0.1",
                        Port:         5432,
                        Database:     "writwhit",
                        Username:     "postgres",
                        Password:     "postgres",
                        SSLMode:      "disable",
                        TimeZone:     "UTC",
                        DSN:          "", 
                        MaxOpenConns: 25,
                        MaxIdleConns: 10,
                        MaxLifetime:  5 * time.Minute,
                },
                JWT: JWTConfig{
                        Secret:          "change-me-in-production",
                        AccessTokenTTL:  15 * time.Minute,
                        RefreshTokenTTL: 7 * 24 * time.Hour,
                        Issuer:          "writwhit",
                },
                Session: SessionConfig{
                        CookieName:        "writwhit_session",
                        RefreshCookieName: "writwhit_refresh",
                        MaxAge:            7 * 24 * time.Hour,
                        Secure:            false,
                        HttpOnly:          true,
                        SameSite:          "Lax",
                        MaxSessionsPerUser:        5,
                        RequireFingerprintBinding: true,
                        IdleTimeout:               0,
                        AbsoluteTimeout:           0,
                },
                CSRF: CSRFConfig{
                        Age: 168 * time.Hour,
                },
                CORS: CORSConfig{
                        AllowOrigins: []string{"http://localhost:3000", "http://localhost:5173"},
                        AllowMethods: []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
                        AllowHeaders: []string{"Origin", "Content-Type", "Authorization", "X-Request-ID", "X-CSRF-Token"},
                },
                Security: SecurityConfig{
                        EnableAntiBot:      true,
                        EnableFingerprint:  true,
                        RateLimit: RateLimitConfig{
                                PerUser:   120,
                                PerIPAnon: 60,
                        },
                        LoginLimit: LoginLimitConfig{
                                MaxAttempts:   5,          
                                LockDuration:  30 * time.Second, 
                                Window:        time.Minute,
                        },
                },
                Cloudinary: CloudinaryConfig{
                        FolderPrefix: "writwhit",
                },
                Mail: MailConfig{
                        Enabled: false,
                        Port:   587,
                        FromName: "writwhit",
                        FromAddress: "no-reply@writwhit.local",
                        NoopOutDir: "/tmp/writwhit-mails",
                },
                Auth: AuthConfig{
                        EmailVerifyTokenTTL:  24 * time.Hour,
                        PasswordResetTokenTTL: 1 * time.Hour,
                        AppBaseURL:           "http://localhost:3000",
                        ResendCooldown:       60 * time.Second,
                        SweeperInterval:      10 * time.Minute,
                },
        }
}

// Load reads configuration from the .env file (if present) and then from
// real environment variables, falling back to Default() values when a
// variable is unset or unparseable. Missing required secrets will cause
// a non-nil error to be returned.
//
// The .env file is optional: if it doesn't exist, godotenv returns an
// error which we silently ignore (real env vars still apply). This lets
// the binary run in containerised environments that inject env vars
// directly without a .env file.
func Load() (*Config, error) {
        return loadFrom(".env")
}

// loadFrom is the testable core of Load: it loads the given .env file
// (silently ignoring "file not found"), then reads env vars into a
// Default()-seeded Config.
func loadFrom(envPath string) (*Config, error) {
        // Load .env file. We use Load (not Overload) so explicit shell env
        // vars still win over .env entries — important for 12-factor deploys.
        if err := godotenv.Load(envPath); err != nil {
                // Only log; don't fail — the file is optional. Real env vars
                // may still be present (e.g. in Docker / k8s).
                fmt.Fprintf(os.Stderr, "config: .env not loaded (%v); relying on process env\n", err)
        }

        cfg := Default()

        // --- Server ---
        if v := os.Getenv("WRITWHIT_SERVER_PORT"); v != "" {
                cfg.Server.Port = v
        }
        if v := os.Getenv("SERVER_PORT"); v != "" {
                cfg.Server.Port = v
        }
        if d, err := time.ParseDuration(os.Getenv("WRITWHIT_SERVER_READ_TIMEOUT")); err == nil {
                cfg.Server.ReadTimeout = d
        } else if v := os.Getenv("WRITWHIT_SERVER_READ_TIMEOUT"); v != "" {
                return nil, fmt.Errorf("invalid WRITWHIT_SERVER_READ_TIMEOUT %q: %w", v, err)
        }
        if d, err := time.ParseDuration(os.Getenv("WRITWHIT_SERVER_WRITE_TIMEOUT")); err == nil {
                cfg.Server.WriteTimeout = d
        } else if v := os.Getenv("WRITWHIT_SERVER_WRITE_TIMEOUT"); v != "" {
                return nil, fmt.Errorf("invalid WRITWHIT_SERVER_WRITE_TIMEOUT %q: %w", v, err)
        }
        if d, err := time.ParseDuration(os.Getenv("WRITWHIT_SERVER_IDLE_TIMEOUT")); err == nil {
                cfg.Server.IdleTimeout = d
        }

        // --- Database ---
        // DB_CONNECTION selects the driver: "pgsql"/"postgres" → PostgreSQL. Defaults to "pgsql".
        if v := os.Getenv("DB_CONNECTION"); v != "" {
                cfg.Database.Driver = normalizeDriver(v)
        } else if v := os.Getenv("DB_DRIVER"); v != "" {
                // Backwards-compatible alias.
                cfg.Database.Driver = normalizeDriver(v)
        }
        // PostgreSQL discrete fields.
        if v := os.Getenv("DB_HOST"); v != "" {
                cfg.Database.Host = v
        }
        if v := os.Getenv("DB_PORT"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        cfg.Database.Port = n
                } else {
                        return nil, fmt.Errorf("invalid DB_PORT %q: %w", v, err)
                }
        }
        if v := os.Getenv("DB_DATABASE"); v != "" {
                cfg.Database.Database = v
        }
        if v := os.Getenv("DB_USERNAME"); v != "" {
                cfg.Database.Username = v
        } else if v := os.Getenv("DB_USER"); v != "" {
                // Common alias used by some PG clients.
                cfg.Database.Username = v
        }
        if v := os.Getenv("DB_PASSWORD"); v != "" {
                cfg.Database.Password = v
        }
        if v := os.Getenv("DB_SSLMODE"); v != "" {
                cfg.Database.SSLMode = v
        } else if v := os.Getenv("DB_SSL_MODE"); v != "" {
                cfg.Database.SSLMode = v
        }
        if v := os.Getenv("DB_TIMEZONE"); v != "" {
                cfg.Database.TimeZone = v
        }
        // Optional explicit DSN override (URL-style). When set, it takes
        // precedence over the discrete fields — useful for Heroku-style
        // DATABASE_URL.
        if v := os.Getenv("DATABASE_URL"); v != "" {
                cfg.Database.DSN = v
        } else if v := os.Getenv("DB_URL"); v != "" {
                cfg.Database.DSN = v
        } else if v := os.Getenv("WRITWHIT_DB_DSN"); v != "" {
                // Legacy alias from previous config versions.
                cfg.Database.DSN = v
        }
        // Connection pool tuning.
        if v := os.Getenv("DB_MAX_OPEN_CONNS"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        cfg.Database.MaxOpenConns = n
                } else {
                        return nil, fmt.Errorf("invalid DB_MAX_OPEN_CONNS %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_DB_MAX_OPEN"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        cfg.Database.MaxOpenConns = n
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_DB_MAX_OPEN %q: %w", v, err)
                }
        }
        if v := os.Getenv("DB_MAX_IDLE_CONNS"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        cfg.Database.MaxIdleConns = n
                } else {
                        return nil, fmt.Errorf("invalid DB_MAX_IDLE_CONNS %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_DB_MAX_IDLE"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        cfg.Database.MaxIdleConns = n
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_DB_MAX_IDLE %q: %w", v, err)
                }
        }
        if d, err := time.ParseDuration(os.Getenv("DB_CONN_MAX_LIFETIME")); err == nil {
                cfg.Database.MaxLifetime = d
        } else if d, err := time.ParseDuration(os.Getenv("WRITWHIT_DB_MAX_LIFETIME")); err == nil {
                cfg.Database.MaxLifetime = d
        }

        // --- JWT ---
        if v := os.Getenv("JWT_SECRET"); v != "" {
                cfg.JWT.Secret = v
        } else if v := os.Getenv("WRITWHIT_JWT_SECRET"); v != "" {
                cfg.JWT.Secret = v
        }
        if d, err := time.ParseDuration(os.Getenv("JWT_ACCESS_TTL")); err == nil {
                cfg.JWT.AccessTokenTTL = d
        } else if d, err := time.ParseDuration(os.Getenv("WRITWHIT_JWT_ACCESS_TTL")); err == nil {
                cfg.JWT.AccessTokenTTL = d
        }
        if d, err := time.ParseDuration(os.Getenv("JWT_REFRESH_TTL")); err == nil {
                cfg.JWT.RefreshTokenTTL = d
        } else if d, err := time.ParseDuration(os.Getenv("WRITWHIT_JWT_REFRESH_TTL")); err == nil {
                cfg.JWT.RefreshTokenTTL = d
        }
        if v := os.Getenv("JWT_ISSUER"); v != "" {
                cfg.JWT.Issuer = v
        } else if v := os.Getenv("WRITWHIT_JWT_ISSUER"); v != "" {
                cfg.JWT.Issuer = v
        }
        // Separate signing secrets for anti-bot tokens and CSRF. Each falls back
        // to the main JWT secret when unset so existing deployments keep working.
        if v := os.Getenv("ACW_SECRET"); v != "" {
                cfg.JWT.ACWSecret = v
        }
        if v := os.Getenv("CND_SECRET"); v != "" {
                cfg.JWT.CNDSecret = v
        }
        if v := os.Getenv("CSRF_SECRET"); v != "" {
                cfg.JWT.CSRFSecret = v
        }
        // Apply fallbacks: empty secret → reuse JWT secret.
        if cfg.JWT.ACWSecret == "" {
                cfg.JWT.ACWSecret = cfg.JWT.Secret
        }
        if cfg.JWT.CNDSecret == "" {
                cfg.JWT.CNDSecret = cfg.JWT.Secret
        }
        if cfg.JWT.CSRFSecret == "" {
                cfg.JWT.CSRFSecret = cfg.JWT.Secret
        }

        // --- Session ---
        if v := os.Getenv("SESSION_COOKIE_NAME"); v != "" {
                cfg.Session.CookieName = v
        } else if v := os.Getenv("WRITWHIT_SESSION_COOKIE_NAME"); v != "" {
                cfg.Session.CookieName = v
        }
        if v := os.Getenv("SESSION_REFRESH_COOKIE_NAME"); v != "" {
                cfg.Session.RefreshCookieName = v
        } else if v := os.Getenv("WRITWHIT_SESSION_REFRESH_COOKIE_NAME"); v != "" {
                cfg.Session.RefreshCookieName = v
        }
        if d, err := time.ParseDuration(os.Getenv("SESSION_MAX_AGE")); err == nil {
                cfg.Session.MaxAge = d
        } else if d, err := time.ParseDuration(os.Getenv("WRITWHIT_SESSION_MAX_AGE")); err == nil {
                cfg.Session.MaxAge = d
        }
        if v := os.Getenv("SESSION_SECURE"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Session.Secure = b
                }
        } else if v := os.Getenv("WRITWHIT_SESSION_SECURE"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Session.Secure = b
                }
        }
        if v := os.Getenv("SESSION_HTTP_ONLY"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Session.HttpOnly = b
                }
        } else if v := os.Getenv("WRITWHIT_SESSION_HTTP_ONLY"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Session.HttpOnly = b
                }
        }
        if v := os.Getenv("SESSION_SAMESITE"); v != "" {
                cfg.Session.SameSite = v
        } else if v := os.Getenv("WRITWHIT_SESSION_SAMESITE"); v != "" {
                cfg.Session.SameSite = v
        }

        if v := os.Getenv("SESSION_MAX_SESSIONS_PER_USER"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        cfg.Session.MaxSessionsPerUser = n
                }
        }
        if v := os.Getenv("SESSION_REQUIRE_FINGERPRINT_BINDING"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Session.RequireFingerprintBinding = b
                }
        }
        if d, err := time.ParseDuration(os.Getenv("SESSION_IDLE_TIMEOUT")); err == nil {
                cfg.Session.IdleTimeout = d
        }
        if d, err := time.ParseDuration(os.Getenv("SESSION_ABSOLUTE_TIMEOUT")); err == nil {
                cfg.Session.AbsoluteTimeout = d
        }

        // CSRF_AGE controls how long an issued CSRF token (and its cookie) remain valid. 
        if d, err := time.ParseDuration(os.Getenv("CSRF_AGE")); err == nil {
                cfg.CSRF.Age = d
        } else if v := os.Getenv("CSRF_AGE"); v != "" {
                return nil, fmt.Errorf("invalid CSRF_AGE %q: %w", v, err)
        }
        // WRITWHIT_CSRF_AGE is a backwards-compatible alias.
        if d, err := time.ParseDuration(os.Getenv("WRITWHIT_CSRF_AGE")); err == nil {
                cfg.CSRF.Age = d
        } else if v := os.Getenv("WRITWHIT_CSRF_AGE"); v != "" {
                return nil, fmt.Errorf("invalid WRITWHIT_CSRF_AGE %q: %w", v, err)
        }

        // --- CORS ---
        if v := os.Getenv("CORS_ORIGINS"); v != "" {
                cfg.CORS.AllowOrigins = splitCSV(v)
        } else if v := os.Getenv("WRITWHIT_CORS_ORIGINS"); v != "" {
                cfg.CORS.AllowOrigins = splitCSV(v)
        }
        if v := os.Getenv("CORS_METHODS"); v != "" {
                cfg.CORS.AllowMethods = splitCSV(v)
        } else if v := os.Getenv("WRITWHIT_CORS_METHODS"); v != "" {
                cfg.CORS.AllowMethods = splitCSV(v)
        }
        if v := os.Getenv("CORS_HEADERS"); v != "" {
                cfg.CORS.AllowHeaders = splitCSV(v)
        } else if v := os.Getenv("WRITWHIT_CORS_HEADERS"); v != "" {
                cfg.CORS.AllowHeaders = splitCSV(v)
        }

        // --- Security ---
        if v := os.Getenv("SECURITY_ANTIBOT"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Security.EnableAntiBot = b
                }
        } else if v := os.Getenv("WRITWHIT_SECURITY_ANTIBOT"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Security.EnableAntiBot = b
                }
        }
        if v := os.Getenv("SECURITY_FINGERPRINT"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Security.EnableFingerprint = b
                }
        } else if v := os.Getenv("WRITWHIT_SECURITY_FINGERPRINT"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Security.EnableFingerprint = b
                }
        }
        // RATE_LIMIT_PER_USER: per-user-id request limit per minute (authenticated requests). 
        if v := os.Getenv("SECURITY_RATE_LIMIT_PER_USER"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        if n <= 0 {
                                return nil, fmt.Errorf("SECURITY_RATE_LIMIT_PER_USER must be > 0, got %d", n)
                        }
                        cfg.Security.RateLimit.PerUser = n
                } else {
                        return nil, fmt.Errorf("invalid SECURITY_RATE_LIMIT_PER_USER %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_SECURITY_RATE_LIMIT_PER_USER"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        if n <= 0 {
                                return nil, fmt.Errorf("WRITWHIT_SECURITY_RATE_LIMIT_PER_USER must be > 0, got %d", n)
                        }
                        cfg.Security.RateLimit.PerUser = n
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_SECURITY_RATE_LIMIT_PER_USER %q: %w", v, err)
                }
        }
        // RATE_LIMIT_PER_IP_ANON: per-IP request limit per minute (anonymous requests). 
        if v := os.Getenv("SECURITY_RATE_LIMIT_PER_IP_ANON"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        if n <= 0 {
                                return nil, fmt.Errorf("SECURITY_RATE_LIMIT_PER_IP_ANON must be > 0, got %d", n)
                        }
                        cfg.Security.RateLimit.PerIPAnon = n
                } else {
                        return nil, fmt.Errorf("invalid SECURITY_RATE_LIMIT_PER_IP_ANON %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_SECURITY_RATE_LIMIT_PER_IP_ANON"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        if n <= 0 {
                                return nil, fmt.Errorf("WRITWHIT_SECURITY_RATE_LIMIT_PER_IP_ANON must be > 0, got %d", n)
                        }
                        cfg.Security.RateLimit.PerIPAnon = n
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_SECURITY_RATE_LIMIT_PER_IP_ANON %q: %w", v, err)
                }
        }
        // Login brute-force lockout (failed-login rate limit).
        if v := os.Getenv("LOGIN_MAX_ATTEMPTS"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        if n <= 0 {
                                return nil, fmt.Errorf("LOGIN_MAX_ATTEMPTS must be > 0, got %d", n)
                        }
                        cfg.Security.LoginLimit.MaxAttempts = n
                } else {
                        return nil, fmt.Errorf("invalid LOGIN_MAX_ATTEMPTS %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_LOGIN_MAX_ATTEMPTS"); v != "" {
                if n, err := strconv.Atoi(v); err == nil {
                        if n <= 0 {
                                return nil, fmt.Errorf("WRITWHIT_LOGIN_MAX_ATTEMPTS must be > 0, got %d", n)
                        }
                        cfg.Security.LoginLimit.MaxAttempts = n
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_LOGIN_MAX_ATTEMPTS %q: %w", v, err)
                }
        }
        // LOGIN_LOCK_DURATION: how long the (ip|username) key stays locked after MaxAttempts is reached.
        if v := os.Getenv("LOGIN_LOCK_DURATION"); v != "" {
                if d, err := time.ParseDuration(v); err == nil {
                        if d <= 0 {
                                return nil, fmt.Errorf("LOGIN_LOCK_DURATION must be > 0, got %v", d)
                        }
                        cfg.Security.LoginLimit.LockDuration = d
                } else {
                        return nil, fmt.Errorf("invalid LOGIN_LOCK_DURATION %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_LOGIN_LOCK_DURATION"); v != "" {
                if d, err := time.ParseDuration(v); err == nil {
                        if d <= 0 {
                                return nil, fmt.Errorf("WRITWHIT_LOGIN_LOCK_DURATION must be > 0, got %v", d)
                        }
                        cfg.Security.LoginLimit.LockDuration = d
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_LOGIN_LOCK_DURATION %q: %w", v, err)
                }
        }
        // LOGIN_WINDOW: sliding window over which failed attempts are counted.
        if v := os.Getenv("LOGIN_WINDOW"); v != "" {
                if d, err := time.ParseDuration(v); err == nil {
                        if d <= 0 {
                                return nil, fmt.Errorf("LOGIN_WINDOW must be > 0, got %v", d)
                        }
                        cfg.Security.LoginLimit.Window = d
                } else {
                        return nil, fmt.Errorf("invalid LOGIN_WINDOW %q: %w", v, err)
                }
        } else if v := os.Getenv("WRITWHIT_LOGIN_WINDOW"); v != "" {
                if d, err := time.ParseDuration(v); err == nil {
                        if d <= 0 {
                                return nil, fmt.Errorf("WRITWHIT_LOGIN_WINDOW must be > 0, got %v", d)
                        }
                        cfg.Security.LoginLimit.Window = d
                } else {
                        return nil, fmt.Errorf("invalid WRITWHIT_LOGIN_WINDOW %q: %w", v, err)
                }
        }
        // Trusted proxy list — controls whether X-Forwarded-For / X-Real-IP are
        // honoured. CSV, e.g. "127.0.0.1,10.0.0.0/8,172.16.0.0/12".
        if v := os.Getenv("TRUSTED_PROXIES"); v != "" {
                cfg.Security.TrustedProxies = splitCSV(v)
        } else if v := os.Getenv("WRITWHIT_TRUSTED_PROXIES"); v != "" {
                cfg.Security.TrustedProxies = splitCSV(v)
        }
        // Static IP blocklist fed into the risk scorer's ip_reputation rule.
        if v := os.Getenv("BLOCKED_IPS"); v != "" {
                cfg.Security.BlockedIPs = splitCSV(v)
        }
        // Session store persistence path. When set, the session store snapshots to
        // this file periodically and loads it on startup so sessions survive restarts.
        if v := os.Getenv("SESSION_SNAPSHOT_PATH"); v != "" {
                cfg.Security.SessionSnapshotPath = v
        }

        // --- Cloudinary ---
        if v := os.Getenv("CLOUDINARY_CLOUD_NAME"); v != "" {
                cfg.Cloudinary.CloudName = v
        }
        if v := os.Getenv("CLOUDINARY_API_KEY"); v != "" {
                cfg.Cloudinary.APIKey = v
        }
        if v := os.Getenv("CLOUDINARY_API_SECRET"); v != "" {
                cfg.Cloudinary.APISecret = v
        }
        if v := os.Getenv("CLOUDINARY_FOLDER_PREFIX"); v != "" {
                cfg.Cloudinary.FolderPrefix = v
        }

        // --- Mail ---
        if v := os.Getenv("MAIL_ENABLED"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Mail.Enabled = b
                }
        }
        if v := os.Getenv("MAIL_HOST"); v != "" {
                cfg.Mail.Host = v
        }
        if v := os.Getenv("MAIL_PORT"); v != "" {
                if p, err := strconv.Atoi(v); err == nil {
                        cfg.Mail.Port = p
                }
        }
        if v := os.Getenv("MAIL_USERNAME"); v != "" {
                cfg.Mail.Username = v
        }
        if v := os.Getenv("MAIL_PASSWORD"); v != "" {
                cfg.Mail.Password = v
        }
        if v := os.Getenv("MAIL_FROM_ADDRESS"); v != "" {
                cfg.Mail.FromAddress = v
        }
        if v := os.Getenv("MAIL_FROM_NAME"); v != "" {
                cfg.Mail.FromName = v
        }
        if v := os.Getenv("MAIL_SKIP_TLS"); v != "" {
                if b, err := strconv.ParseBool(v); err == nil {
                        cfg.Mail.SkipTLS = b
                }
        }
        if v := os.Getenv("MAIL_NOOP_OUT_DIR"); v != "" {
                cfg.Mail.NoopOutDir = v
        }

        // --- Auth tokens ---
        if d, err := time.ParseDuration(os.Getenv("AUTH_EMAIL_VERIFY_TTL")); err == nil {
                if d > 0 {
                        cfg.Auth.EmailVerifyTokenTTL = d
                }
        }
        if d, err := time.ParseDuration(os.Getenv("AUTH_PASSWORD_RESET_TTL")); err == nil {
                if d > 0 {
                        cfg.Auth.PasswordResetTokenTTL = d
                }
        }
        if v := os.Getenv("APP_BASE_URL"); v != "" {
                cfg.Auth.AppBaseURL = v
        }
        if d, err := time.ParseDuration(os.Getenv("AUTH_RESEND_COOLDOWN")); err == nil {
                if d > 0 {
                        cfg.Auth.ResendCooldown = d
                }
        }
        if d, err := time.ParseDuration(os.Getenv("AUTH_SWEEPER_INTERVAL")); err == nil {
                if d > 0 {
                        cfg.Auth.SweeperInterval = d
                }
        }

        // --- App environment ---
        env := os.Getenv("APP_ENV")
        if env == "" {
                env = os.Getenv("WRITWHIT_ENV")
        }

        // Validate required secrets in production.
        if env == "production" {
                if cfg.JWT.Secret == "change-me-in-production" {
                        return nil, fmt.Errorf("JWT_SECRET must be set in production")
                }
                if cfg.Session.SameSite == "" {
                        return nil, fmt.Errorf("SESSION_SAMESITE must be set in production")
                }
                if cfg.Database.Driver == "pgsql" || cfg.Database.Driver == "postgres" {
                        if cfg.Database.Password == "" {
                                return nil, fmt.Errorf("DB_PASSWORD must be set in production")
                        }
                        if cfg.Database.SSLMode == "disable" {
                                return nil, fmt.Errorf("DB_SSLMODE=disable is forbidden in production")
                        }
                }
                if cfg.CSRF.Age <= 0 {
                        return nil, fmt.Errorf("CSRF_AGE must be a positive duration in production")
                }
                if cfg.Mail.Enabled {
                        if cfg.Mail.Host == "" {
                                return nil, fmt.Errorf("MAIL_HOST must be set when MAIL_ENABLED=true in production")
                        }
                        if cfg.Mail.Port <= 0 {
                                return nil, fmt.Errorf("MAIL_PORT must be set when MAIL_ENABLED=true in production")
                        }
                        if cfg.Mail.FromAddress == "" {
                                return nil, fmt.Errorf("MAIL_FROM_ADDRESS must be set when MAIL_ENABLED=true in production")
                        }
                        if cfg.Mail.SkipTLS {
                                return nil, fmt.Errorf("MAIL_SKIP_TLS=true is forbidden in production")
                        }
                }
                if cfg.Auth.AppBaseURL == "" {
                        return nil, fmt.Errorf("APP_BASE_URL must be set in production (used for email links)")
                }
        }

        return cfg, nil
}

// normalizeDriver maps user-facing driver aliases to the canonical gorm
// dialector name used by database.Connect.
func normalizeDriver(driver string) string {
        driver = strings.ToLower(strings.TrimSpace(driver))
        if driver == "pgsql" {
                return "postgres"
        }
        return driver
}

// splitCSV memecah string yang dipisahkan koma (CSV) menjadi slice string,
// sekaligus membersihkan spasi berlebih di setiap elemennya.
func splitCSV(s string) []string {
        if s == "" {
                return nil
        }
        
        parts := strings.Split(s, ",")
        var result []string
        
        for _, p := range parts {
                trimmed := strings.TrimSpace(p)
                if trimmed != "" {
                        result = append(result, trimmed)
                }
        }
        
        return result
}