// Package database wraps gorm.DB with a package-level singleton and a
// small connection/lifecycle API. The bootstrap entry point calls Connect()
// to open the configured PostgreSQL database and runs migrations.
//
// Migrations are intentionally minimal here: each controller owns its own
// model definitions. The controller's model packages register themselves
// with database via RegisterModels from their init() — app.go blank-imports
// each controller package so the init() calls run before Connect.
package database

import (
        "context"
        "fmt"
        "sort"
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

// migrationFirstTables lists tables that must be migrated before every
// other registered model. GORM's AutoMigrate reorders models by the
// constraint dependencies it can infer from belongs-to declarations — but
// a has-many declared only on the parent side (Book.BookCharacters →
// book_characters.book_id) records no dependency, and Go's init order may
// register the child model before the parent (controller/book imports
// controller/bookcharacter). Without this priority the child table's
// inline FOREIGN KEY fails on a fresh database ("relation books does not
// exist"). Many2many join tables are NOT affected — GORM parses their
// dependencies itself.
var migrationFirstTables = map[string]bool{
        "books": true,
}

// isMigrationFirst reports whether the model's table is listed in
// migrationFirstTables. Models without a TableName() method are never
// prioritised.
func isMigrationFirst(v interface{}) bool {
        if t, ok := v.(interface{ TableName() string }); ok {
                return migrationFirstTables[t.TableName()]
        }
        return false
}

// Connect opens the configured PostgreSQL database, tunes the connection
// pool and runs AutoMigrate over all registered models. Returns an error if
// the driver is unsupported or the gorm Open call fails.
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

        // Run migrations for every registered model. Priority tables first.
        registryMu.RLock()
        models := append([]interface{}{}, modelRegistry...)
        registryMu.RUnlock()
        sort.SliceStable(models, func(i, j int) bool {
                return isMigrationFirst(models[i]) && !isMigrationFirst(models[j])
        })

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
