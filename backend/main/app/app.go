// Package app — app.go is the composition root: it constructs the database
// connection, the router.Deps (security stack), the router.Repos + Handlers,
// the gin engine with its middleware chain + routes, and the underlying
// *http.Server. Run / Shutdown implement the process lifecycle (graceful
// drain on SIGINT / SIGTERM).
//
// The HTTP wiring (Deps, middleware, routes, adapters) lives in package
// router (main/router). app imports router; router does NOT import app —
// this keeps the dependency graph acyclic.
//
// Bootstrap flow (server/main.go):
//
//      cfg := config.Load()
//      logger.Init(cfg)
//      a, err := app.New(cfg)
//      ...
//      go a.Run()
//      <-ctx.Done()  // SIGINT / SIGTERM
//      a.Shutdown(shutdownCtx)
package app

import (
        "context"
        "errors"
        "net/http"
        "os"
        "time"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/config"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/modules/authtoken"
        "github.com/writwhit/backend/main/router"
        "go.uber.org/zap"

        // Blank imports ensure each controller's init() runs (RegisterModels is
        // called from there) so database.Connect's AutoMigrate picks up every
        // model. The packages are also imported transitively via router's
        // BuildRepos / BuildHandlers, but importing them explicitly here makes
        // the boot-order guarantee clear.
        _ "github.com/writwhit/backend/main/controller/user"
        _ "github.com/writwhit/backend/main/controller/userfollower"
        _ "github.com/writwhit/backend/main/controller/book"
        _ "github.com/writwhit/backend/main/controller/bookmark"
        _ "github.com/writwhit/backend/main/controller/booklike"
        _ "github.com/writwhit/backend/main/controller/arc"
        _ "github.com/writwhit/backend/main/controller/chapter"
        _ "github.com/writwhit/backend/main/controller/chapterupvote"
        _ "github.com/writwhit/backend/main/controller/paragraph"
        _ "github.com/writwhit/backend/main/controller/rating"
        _ "github.com/writwhit/backend/main/controller/category"
        _ "github.com/writwhit/backend/main/controller/tag"
        _ "github.com/writwhit/backend/main/controller/bookcomment"
        _ "github.com/writwhit/backend/main/controller/paragraphcomment"
        _ "github.com/writwhit/backend/main/controller/bookcharacter"
        _ "github.com/writwhit/backend/main/controller/checkpoint"
        _ "github.com/writwhit/backend/main/modules/authtoken"
)

// sessionSweeperInterval is how often the session store's background goroutine
// evicts expired sessions. It's a backstop for the per-session time.AfterFunc
// timers (which can be stopped / leaked in edge cases).
const sessionSweeperInterval = 5 * time.Minute

// App is the application container. It owns the gin engine, the *http.Server,
// the wired router.Deps / router.Repos / router.Handlers, and a cancellable
// context driving the session-store sweeper goroutine.
type App struct {
        cfg      *config.Config
        logger   *zap.Logger
        engine   *gin.Engine
        deps     *router.Deps
        repos    *router.Repos
        handlers *router.Handlers
        server   *http.Server

        // sweeperCancel stops the session-store sweeper goroutine on Shutdown.
        sweeperCancel context.CancelFunc
}

// New constructs an App. It performs every wiring step in dependency order:
//
//  1. Initialise the structured logger.
//  2. Connect the database (AutoMigrate runs over every model registered via
//     database.RegisterModels by controller init() functions).
//  3. Construct the security-stack Deps (router.NewDeps).
//  4. Build the controller repos (router.BuildRepos).
//  5. Build the controller handlers + services (router.BuildHandlers, wiring
//     cross-domain resolvers).
//  6. Seed predefined categories.
//  7. Construct the gin engine and register middlewares + routes.
//  8. Configure the *http.Server with config-driven timeouts.
//  9. Start the session-store sweeper goroutine + other background sweepers.
func New(cfg *config.Config) (*App, error) {
        if cfg == nil {
                return nil, errors.New("app: nil config")
        }

        // 1. Logger.
        if err := logger.Init(cfg); err != nil {
                return nil, err
        }
        log := logger.L

        // 2. Database.
        if err := database.Connect(cfg); err != nil {
                return nil, err
        }

        // 3. Deps (security stack + storage).
        deps, err := router.NewDeps(cfg)
        if err != nil {
                return nil, err
        }

        // 3a. Enable session-store persistence when a snapshot path is configured.
        if cfg.Security.SessionSnapshotPath != "" {
                deps.SessionStore.SetSnapshotPath(cfg.Security.SessionSnapshotPath)
                if err := deps.SessionStore.LoadSnapshot(); err != nil {
                        log.Warn("session snapshot load failed; starting with empty store", zap.Error(err))
                } else {
                        log.Info("session snapshot loaded", zap.String("path", cfg.Security.SessionSnapshotPath))
                }
        }

        // 4. Repos.
        repos := router.BuildRepos(database.GetDB())

        // 5. Handlers.
        handlers, err := router.BuildHandlers(deps, repos)
        if err != nil {
                return nil, err
        }

        // 6. Seed predefined categories (idempotent).
        if err := router.SeedCategories(handlers); err != nil {
                log.Warn("category seed failed; continuing", zap.Error(err))
        } else {
                log.Info("category seed complete")
        }

        // 7. Gin engine + middlewares + routes.
        if isProduction(cfg) {
                gin.SetMode(gin.ReleaseMode)
        }
        r := gin.New()
        if err := router.RegisterMiddlewares(r, deps); err != nil {
                return nil, err
        }
        if err := router.RegisterRoutes(r, deps, repos, handlers); err != nil {
                return nil, err
        }

        // 8. *http.Server.
        server := &http.Server{
                Addr:              cfg.Server.Port,
                Handler:           r,
                ReadHeaderTimeout: cfg.Server.ReadTimeout,
                ReadTimeout:       cfg.Server.ReadTimeout,
                WriteTimeout:      cfg.Server.WriteTimeout,
                IdleTimeout:       cfg.Server.IdleTimeout,
        }

        // 9. Start the session-store sweeper + snapshotter.
        sweeperCtx, sweeperCancel := context.WithCancel(context.Background())
        deps.SessionStore.StartSweeper(sweeperCtx, sessionSweeperInterval)
        if cfg.Security.SessionSnapshotPath != "" {
                deps.SessionStore.StartSnapshotter(sweeperCtx, 2*time.Minute)
        }
        if deps.FailedLoginTracker != nil {
                deps.FailedLoginTracker.StartSweeper(sweeperCtx, 5*time.Minute)
        }
        if deps.VelocityTracker != nil {
                deps.VelocityTracker.StartSweeper(sweeperCtx, 2*time.Minute)
        }
        // Auth-token sweeper: periodically deletes expired auth_tokens rows.
        authTokenInterval := cfg.Auth.SweeperInterval
        if authTokenInterval <= 0 {
                authTokenInterval = 10 * time.Minute
        }
        go startAuthTokenSweeper(sweeperCtx, repos.AuthToken, authTokenInterval, log)

        a := &App{
                cfg:           cfg,
                logger:        log,
                engine:        r,
                deps:          deps,
                repos:         repos,
                handlers:      handlers,
                server:        server,
                sweeperCancel: sweeperCancel,
        }

        if a.logger != nil {
                a.logger.Info("writwhit app constructed",
                        zap.String("port", cfg.Server.Port),
                        zap.String("env", os.Getenv("WRITWHIT_ENV")),
                )
        }

        return a, nil
}

// Run starts the HTTP server. It blocks until the server returns a non-nil
// error (e.g. http.ErrServerClosed after Shutdown). Calling Shutdown from
// another goroutine causes Run to return nil.
func (a *App) Run() error {
        if a.logger != nil {
                a.logger.Info("http server starting",
                        zap.String("addr", a.cfg.Server.Port),
                )
        }
        err := a.server.ListenAndServe()
        if err != nil && !errors.Is(err, http.ErrServerClosed) {
                return err
        }
        return nil
}

// Shutdown gracefully drains in-flight requests within the given deadline
// and stops accepting new ones. It also stops the session-store sweeper
// goroutine. Safe to call multiple times.
func (a *App) Shutdown(ctx context.Context) error {
        if a.logger != nil {
                a.logger.Info("http server shutting down")
        }
        // Stop the session-store sweeper.
        if a.sweeperCancel != nil {
                a.sweeperCancel()
        }
        // Drain the in-process event bus: stop accepting new publishes and
        // wait for in-flight subscribers (recorder inserts, aggregator counter
        // updates) to complete within the ctx deadline so events dispatched
        // during shutdown are not lost.
        if a.deps != nil && a.deps.EventBus != nil {
                if err := a.deps.EventBus.Shutdown(ctx); err != nil {
                        if a.logger != nil {
                                a.logger.Warn("event bus shutdown exceeded deadline", zap.Error(err))
                        }
                }
        }
        if err := a.server.Shutdown(ctx); err != nil {
                if a.logger != nil {
                        a.logger.Warn("graceful shutdown exceeded deadline, forcing close",
                                zap.Error(err),
                        )
                }
                _ = a.server.Close()
                return err
        }
        if err := database.Close(); err != nil {
                if a.logger != nil {
                        a.logger.Warn("database close failed", zap.Error(err))
                }
        }
        return nil
}

// Router exposes the underlying gin engine. Useful for tests and for
// downstream wiring layers that want to attach additional routes.
func (a *App) Router() *gin.Engine {
        return a.engine
}

// isProduction reports whether the runtime is configured for production.
func isProduction(_ *config.Config) bool {
        return os.Getenv("WRITWHIT_ENV") == "production"
}

// startAuthTokenSweeper periodically deletes expired auth_tokens rows. Runs
// until ctx is cancelled. Failures are logged, not fatal — a missed sweep
// just means rows linger a little longer until the next tick.
func startAuthTokenSweeper(ctx context.Context, repo authtoken.Repository, interval time.Duration, log *zap.Logger) {
        ticker := time.NewTicker(interval)
        defer ticker.Stop()
        for {
                select {
                case <-ctx.Done():
                        return
                case <-ticker.C:
                        n, err := repo.DeleteExpired(ctx, time.Now().UTC())
                        if err != nil {
                                if log != nil {
                                        log.Warn("auth-token sweeper: delete expired failed", zap.Error(err))
                                }
                                continue
                        }
                        if n > 0 && log != nil {
                                log.Info("auth-token sweeper: deleted expired rows", zap.Int64("count", n))
                        }
                }
        }
}