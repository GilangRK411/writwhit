// Package database wraps gorm.DB with a package-level singleton and a
// small connection/lifecycle API. The bootstrap entry point calls Connect()
// to open the configured PostgreSQL database and runs migrations.
//
// Migrations are intentionally minimal here: each controller owns its own
// model definitions. The controller's model packages register themselves
// with database via RegisterModels from their init() — app.go blank-imports
// each controller package so the init() calls run before Connect.
//
// Note: SQLite support was removed because gorm.io/driver/sqlite requires
// CGO (the mattn/go-sqlite3 binding), which complicates Windows builds
// with 32-bit MinGW. Use PostgreSQL via DB_CONNECTION=pgsql in .env.
package database

import (
        "context"
        "fmt"
        "sync"

        "github.com/writwhit/backend/main/config"
        "github.com/writwhit/backend/main/logger"
        "go.uber.org/zap"
        "gorm.io/driver/postgres"
        "gorm.io/gorm"
        gormlogger "gorm.io/gorm/logger"
)

// DB is the package-level gorm.DB singleton. It is nil until Connect is
// called. Callers should prefer GetDB() which returns a non-nil instance
// after boot.
var DB *gorm.DB

// modelRegistry collects migration targets registered by controller packages
// via RegisterModels. Controllers call RegisterModels in their init() so the
// registry is populated before Connect runs.
var (
        modelRegistry []interface{}
        registryMu    sync.RWMutex
)

// RegisterModels appends one or more model structs to the migration list.
// Idempotent; safe for concurrent use. Controller packages call this from
// their init().
func RegisterModels(models ...interface{}) {
        registryMu.Lock()
        defer registryMu.Unlock()
        modelRegistry = append(modelRegistry, models...)
}

// Connect opens the configured PostgreSQL database, tunes the connection
// pool and runs AutoMigrate over all registered models. Returns an error if
// the driver is unsupported or the gorm Open call fails.
//
// Only PostgreSQL is supported. The DSN is built from the DB_* env vars
// (DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD, DB_SSLMODE,
// DB_TIMEZONE) via DatabaseConfig.BuildDSN(), or overridden by DATABASE_URL.
func Connect(cfg *config.Config) error {
        var dialector gorm.Dialector
        var dsnForLog string

        switch cfg.Database.Driver {
        case "pgsql", "postgres", "postgresql":
                dsn := cfg.Database.BuildDSN()
                // For logging we redact the password so it never lands in logs.
                dsnForLog = redactDSN(dsn, cfg.Database.Password)
                dialector = postgres.Open(dsn)
        default:
                return fmt.Errorf("unsupported database driver %q (only PostgreSQL is supported; use 'pgsql' or 'postgres')", cfg.Database.Driver)
        }

        gormCfg := &gorm.Config{
                Logger: gormlogger.Default.LogMode(gormlogger.Warn),
                // Prevent gorm from wrapping transactions for reads (perf).
                SkipDefaultTransaction: true,
        }

        db, err := gorm.Open(dialector, gormCfg)
        if err != nil {
                return fmt.Errorf("gorm open (%s): %w", dsnForLog, err)
        }

        sqlDB, err := db.DB()
        if err != nil {
                return fmt.Errorf("obtain *sql.DB: %w", err)
        }
        sqlDB.SetMaxOpenConns(cfg.Database.MaxOpenConns)
        sqlDB.SetMaxIdleConns(cfg.Database.MaxIdleConns)
        sqlDB.SetConnMaxLifetime(cfg.Database.MaxLifetime)

        // Run migrations for every registered model.
        registryMu.RLock()
        models := append([]interface{}{}, modelRegistry...)
        registryMu.RUnlock()

        if len(models) > 0 {
                if err := db.AutoMigrate(models...); err != nil {
                        return fmt.Errorf("auto migrate: %w", err)
                }
        }

        DB = db
        logger.Info("database connected",
                zap.String("driver", cfg.Database.Driver),
                zap.String("dsn", dsnForLog),
                zap.Int("models", len(models)),
        )
        return nil
}

// Close releases the underlying connection pool. Safe to call multiple times.
func Close() error {
        if DB == nil {
                return nil
        }
        sqlDB, err := DB.DB()
        if err != nil {
                return fmt.Errorf("obtain *sql.DB for close: %w", err)
        }
        if err := sqlDB.Close(); err != nil {
                return fmt.Errorf("close sql.DB: %w", err)
        }
        DB = nil
        return nil
}

// GetDB returns the package-level gorm.DB. Callers must ensure Connect has
// been called first; it panics otherwise to surface boot-order bugs early.
func GetDB() *gorm.DB {
        if DB == nil {
                panic("database: GetDB called before Connect")
        }
        return DB
}

// Transaction executes fn inside a gorm transaction. The fn receives a
// *gorm.DB scoped to the transaction; returning a non-nil error rolls back.
// The context is attached to the transaction so cancellations propagate.
func Transaction(ctx context.Context, fn func(tx *gorm.DB) error) error {
        if DB == nil {
                return fmt.Errorf("database: Transaction called before Connect")
        }
        return DB.WithContext(ctx).Transaction(fn)
}

// redactDSN replaces the password segment of a lib/pq-style DSN with
// "****" so the real credential never appears in logs. This is a simple
// string scan — it does NOT parse the DSN, so it's defensive only.
func redactDSN(dsn, password string) string {
        if password == "" {
                return dsn
        }
        redacted := "password=****"
        // Replace "password=<actual>" with "password=****".
        needle := "password=" + password
        out := []rune(dsn)
        needleRunes := []rune(needle)
        for i := 0; i+len(needleRunes) <= len(out); i++ {
                match := true
                for j := 0; j < len(needleRunes); j++ {
                        if out[i+j] != needleRunes[j] {
                                match = false
                                break
                        }
                }
                if match {
                        result := make([]rune, 0, len(out)-len(needleRunes)+len([]rune(redacted)))
                        result = append(result, out[:i]...)
                        result = append(result, []rune(redacted)...)
                        result = append(result, out[i+len(needleRunes):]...)
                        return string(result)
                }
        }
        return dsn
}
