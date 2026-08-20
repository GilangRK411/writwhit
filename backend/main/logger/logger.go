// Package logger wraps go.uber.org/zap with a package-level singleton so
// the rest of the codebase can log without plumbing a *zap.Logger through
// every call site. It also exposes request-scoped helpers for use with
// context.Context.
//
// Usage:
//
//	if err := logger.Init(cfg); err != nil { ... }
//	defer logger.Sync()
//	logger.Info("hello", logger.RequestID(reqID))
package logger

import (
	"context"
	"fmt"
	"os"
	"sync"

	"github.com/writwhit/backend/main/config"
	"go.uber.org/zap"
)

// L is the package-level zap logger. It is nil until Init is called.
// Direct callers should use the helper funcs (Info/Error/...) which are
// safe no-ops when L is nil.
var L *zap.Logger

// mu guards Init so concurrent initialization is safe.
var mu sync.Mutex

// requestIDKey is the context key used to stash request IDs.
type ctxKey struct{}

var requestIDKey ctxKey

// Init builds the global zap logger. In development (WRITWHIT_ENV != "production"
// or unset) it uses NewDevelopment for human-friendly output; in production it
// uses NewProduction for JSON. Subsequent calls re-initialize L.
func Init(cfg *config.Config) error {
	mu.Lock()
	defer mu.Unlock()

	env := os.Getenv("WRITWHIT_ENV")
	development := env != "production"

	var (
		l   *zap.Logger
		err error
	)
	if development {
		l, err = zap.NewDevelopment()
	} else {
		l, err = zap.NewProduction()
	}
	if err != nil {
		return fmt.Errorf("zap build: %w", err)
	}

	// Attach static fields so every line knows the service name.
	L = l.With(zap.String("service", "writwhit"))
	return nil
}

// Sync flushes any buffered log entries. Safe to call from a deferred
// statement at process exit.
func Sync() {
	if L == nil {
		return
	}
	_ = L.Sync()
}

// WithContext returns a logger enriched with the request ID stored in ctx
// (if any). When ctx has no request ID, the original logger is returned
// unchanged.
func WithContext(ctx context.Context) *zap.Logger {
	if L == nil {
		// Fall back to a no-op logger so callers don't panic during early boot.
		return zap.NewNop()
	}
	if id, ok := ctx.Value(requestIDKey).(string); ok && id != "" {
		return L.With(zap.String("request_id", id))
	}
	return L
}

// RequestID returns a zap field tagging the request id. It is the canonical
// way to attach a request id at the boundary where it is generated (middleware).
func RequestID(id string) zap.Field {
	return zap.String("request_id", id)
}

// WithRequestID returns a derived context carrying the given request id.
// Middleware should call this and pass the returned ctx downstream.
func WithRequestID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, requestIDKey, id)
}

// --- Convenience wrappers ---

// Info logs at info level. No-op when L is nil.
func Info(msg string, fields ...zap.Field) {
	if L == nil {
		return
	}
	L.Info(msg, fields...)
}

// Error logs at error level. No-op when L is nil.
func Error(msg string, fields ...zap.Field) {
	if L == nil {
		return
	}
	L.Error(msg, fields...)
}

// Warn logs at warn level. No-op when L is nil.
func Warn(msg string, fields ...zap.Field) {
	if L == nil {
		return
	}
	L.Warn(msg, fields...)
}

// Debug logs at debug level. No-op when L is nil.
func Debug(msg string, fields ...zap.Field) {
	if L == nil {
		return
	}
	L.Debug(msg, fields...)
}

// Fatal logs at fatal level then exits the process. Even when L is nil
// the process is terminated, because Fatal implies an unrecoverable state.
func Fatal(msg string, fields ...zap.Field) {
	if L != nil {
		L.Fatal(msg, fields...)
		return
	}
	// Logger unavailable: fall back to stderr and exit.
	fmt.Fprintln(os.Stderr, "FATAL:", msg)
	os.Exit(1)
}
