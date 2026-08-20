package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/writwhit/backend/main/app"
	"github.com/writwhit/backend/main/config"
	"github.com/writwhit/backend/main/logger"
	"go.uber.org/zap"
)

// shutdownDeadline bounds how long Shutdown is allowed to drain in-flight
// requests before force-closing the listener.
const shutdownDeadline = 10 * time.Second

func main() {
	// 1. Load configuration (env-driven).
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to load config: %v\n", err)
		os.Exit(1)
	}

	// 2. Initialise the global logger; ensure we flush buffers on exit.
	if err := logger.Init(cfg); err != nil {
		fmt.Fprintf(os.Stderr, "failed to init logger: %v\n", err)
		os.Exit(1)
	}
	defer logger.Sync()

	logger.Info("starting writwhit backend",
		zap.String("event", "bootstrap"),
		zap.String("port", cfg.Server.Port),
	)

	// 3. Build the application container (DB, router, middlewares, handlers).
	a, err := app.New(cfg)
	if err != nil {
		logger.Fatal("failed to construct app", zap.Error(err))
		return
	}

	// 4. Run with graceful shutdown semantics.
	ctx, stop := signal.NotifyContext(context.Background(),
		syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		if err := a.Run(); err != nil {
			errCh <- err
		}
	}()

	select {
	case err := <-errCh:
		if err != nil {
			logger.Fatal("server run failed", zap.Error(err))
		}
	case <-ctx.Done():
		logger.Info("shutdown signal received, draining...")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownDeadline)
		defer cancel()
		if err := a.Shutdown(shutdownCtx); err != nil {
			logger.Error("graceful shutdown failed", zap.Error(err))
		}
		logger.Info("bye")
	}
}
