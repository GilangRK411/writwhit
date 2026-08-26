// Package router — routes.go wires HTTP routes to controller handler methods
// and defines the public health/readiness probes + the wrapDeleteAccount
// orchestration helper.
package router

import (
        "fmt"
        "net/http"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/utils"
)

// RegisterRoutes installs the application's HTTP routes on r. Public routes
// are registered directly on the engine; authenticated routes are registered
// in an auth-gated group that runs RequireAuth → SessionGuard before the
// handler.
func RegisterRoutes(r *gin.Engine, deps *Deps, repos *Repos, handlers *Handlers) error {
        if r == nil || deps == nil || handlers == nil {
                return fmt.Errorf("router: nil arg to RegisterRoutes")
        }
        _ = repos

        // --- Public (no auth) routes ---
        r.GET("/health", healthHandler)
        r.GET("/ready", readyHandler)
        r.GET("/csrf/token", deps.CSRFMiddleware.IssueToken)

        // Auth (login / register / refresh are public; logout is auth-gated).
        r.POST("/auth/register", handlers.User.Register)
        r.POST("/auth/login", handlers.User.Login)
        r.POST("/auth/refresh", handlers.User.Refresh)

        // Books (public reads).
        r.GET("/books", handlers.Book.ListPublic)
        r.GET("/books/search", handlers.Book.Search)
        r.GET("/books/:id", handlers.Book.GetByID)

        // Users (public profile + listings).
        r.GET("/users/:username", handlers.User.GetPublicProfile)
        r.GET("/users/:username/books", handlers.Book.ListByAuthor)
        r.GET("/users/:username/followers", handlers.Follower.ListFollowers)
        r.GET("/users/:username/following", handlers.Follower.ListFollowing)

        // Chapters (public reads — OptionalAuth lets authors see their own drafts).
        r.GET("/chapters/:id", deps.AuthMiddleware.OptionalAuth(), handlers.Chapter.GetByID)
        r.GET("/books/:id/chapters", deps.AuthMiddleware.OptionalAuth(), handlers.Chapter.ListByBook)

        // Arcs (public reads).
        r.GET("/arcs/:id", handlers.Arc.GetByID)
        r.GET("/books/:id/arcs", handlers.Arc.ListByBook)

        // Characters (public reads).
        r.GET("/books/:id/characters", handlers.Character.ListByBook)

        // Paragraphs (public reads).
        r.GET("/chapters/:id/paragraphs", handlers.Paragraph.ListByChapter)
        r.GET("/paragraphs/:id", handlers.Paragraph.GetByID)

        // Comments (public reads).
        r.GET("/books/:id/comments", handlers.BookComment.ListByBook)
        r.GET("/books/:id/comments/:commentId/replies", handlers.BookComment.ListReplies)
        r.GET("/chapters/:id/comments", handlers.ChapterComment.ListByChapter)
        r.GET("/chapters/:id/comments/:commentId/replies", handlers.ChapterComment.ListReplies)
        r.GET("/paragraphs/:id/comments", handlers.ParagraphComment.ListByParagraph)
        r.GET("/paragraphs/:id/comments/:commentId/replies", handlers.ParagraphComment.ListReplies)

        // Like (For Books) and Upvote (For Chapters) (public count reads).
        r.GET("/books/:id/likes", handlers.BookLike.Count)
        r.GET("/chapters/:id/upvotes", handlers.ChapterUpvote.CountUpvotes)

        // Ratings (public stats reads — frontend shows rating_avg without auth).
        r.GET("/books/:id/ratings", handlers.Rating.GetBookStats)

        // Categories (public reads).
        r.GET("/categories", handlers.Category.List)
        r.GET("/categories/:slug", handlers.Category.GetBySlug)
        r.GET("/categories/:slug/books", handlers.Book.ListByCategory)

        // Tags (public reads).
        r.GET("/tags", handlers.Tag.List)
        r.GET("/tags/:slug", handlers.Tag.GetBySlug)
        r.GET("/tags/:slug/books", handlers.Book.ListByTag)

        // --- Authenticated routes (RequireAuth → SessionGuard → handler) ---
        authGrp := r.Group("/")
        authGrp.Use(deps.AuthMiddleware.RequireAuth())
        authGrp.Use(deps.SessionGuard.Enforce())

        // Auth (logout).
        authGrp.POST("/auth/logout", handlers.User.Logout)

        // Users (self-management).
        authGrp.GET("/users/me", handlers.User.GetProfile)
        authGrp.PATCH("/users/me", handlers.User.UpdateProfile)
        authGrp.POST("/users/me/avatar", handlers.User.UploadAvatar)
        authGrp.DELETE("/users/me/avatar", handlers.User.DeleteAvatar)
        authGrp.POST("/users/me/password", handlers.User.ChangePassword)
        authGrp.POST("/users/me/email", handlers.User.ChangeEmail)
        authGrp.DELETE("/users/me", wrapDeleteAccount(handlers))

        // Books (mutations).
        authGrp.POST("/books", handlers.Book.Create)
        authGrp.PATCH("/books/:id", handlers.Book.Update)
        authGrp.DELETE("/books/:id", handlers.Book.Delete)
        authGrp.POST("/books/:id/cover", handlers.Book.UploadCover)
        authGrp.DELETE("/books/:id/cover", handlers.Book.DeleteCover)

        // Chapters (mutations).
        authGrp.POST("/books/:id/chapters", handlers.Chapter.Create)
        authGrp.PATCH("/chapters/:id", handlers.Chapter.Update)
        authGrp.DELETE("/chapters/:id", handlers.Chapter.Delete)
        authGrp.POST("/books/:id/chapters/reorder", handlers.Chapter.Reorder)

        // Paragraphs (mutations).
        authGrp.POST("/chapters/:id/paragraphs", handlers.Paragraph.Create)
        authGrp.POST("/chapters/:id/paragraphs/bulk", handlers.Paragraph.BulkCreate)
        authGrp.POST("/chapters/:id/paragraphs/media", handlers.Paragraph.CreateMedia)
        authGrp.PATCH("/paragraphs/:id", handlers.Paragraph.Update)
        authGrp.PATCH("/paragraphs/:id/media", handlers.Paragraph.UpdateMedia)
        authGrp.DELETE("/paragraphs/:id", handlers.Paragraph.Delete)

        // Arcs (mutations).
        authGrp.POST("/books/:id/arcs", handlers.Arc.Create)
        authGrp.PATCH("/arcs/:id", handlers.Arc.Update)
        authGrp.DELETE("/arcs/:id", handlers.Arc.Delete)
        authGrp.POST("/books/:id/arcs/reorder", handlers.Arc.Reorder)

        // Characters (mutations + photo management).
        authGrp.POST("/books/:id/characters", handlers.Character.Create)
        authGrp.PATCH("/characters/:id", handlers.Character.Update)
        authGrp.DELETE("/characters/:id", handlers.Character.Delete)
        authGrp.POST("/characters/:id/photo", handlers.Character.UploadPhoto)
        authGrp.DELETE("/characters/:id/photo", handlers.Character.DeletePhoto)

        // Followers (mutations + IsFollowing).
        authGrp.POST("/users/:username/follow", handlers.Follower.Follow)
        authGrp.DELETE("/users/:username/follow", handlers.Follower.Unfollow)
        authGrp.GET("/users/:username/follow", handlers.Follower.IsFollowing)

        // Tag click tracking.
        authGrp.POST("/tags/:slug/click", handlers.Tag.Click)

        // Likes (For Books) And Upvote (For Chapters) (auth — toggle + status check).
        authGrp.POST("/books/:id/like", handlers.BookLike.Like)
        authGrp.DELETE("/books/:id/like", handlers.BookLike.Unlike)
        authGrp.GET("/books/:id/like", handlers.BookLike.HasLiked)
        authGrp.POST("/chapters/:id/upvote", handlers.ChapterUpvote.Upvote)
        authGrp.DELETE("/chapters/:id/upvote", handlers.ChapterUpvote.RemoveUpvote)
        authGrp.GET("/chapters/:id/upvote", handlers.ChapterUpvote.HasUpvoted)

        // Ratings (auth — set / get-my / delete). Stats read is public
        // (registered above) so anonymous users can see rating_avg.
        authGrp.POST("/books/:id/rating", handlers.Rating.Rate)
        authGrp.GET("/books/:id/rating", handlers.Rating.GetMyRating)
        authGrp.DELETE("/books/:id/rating", handlers.Rating.DeleteRating)

        // Chapter cover (auth — upload / delete).
        authGrp.POST("/chapters/:id/cover", handlers.Chapter.UploadCover)
        authGrp.DELETE("/chapters/:id/cover", handlers.Chapter.DeleteCover)

        // Chapter checkpoints / autosave / version history (auth).
        authGrp.POST("/chapters/:id/checkpoints", handlers.Checkpoint.Create)
        authGrp.GET("/chapters/:id/checkpoints", handlers.Checkpoint.List)
        authGrp.GET("/chapters/:id/checkpoints/latest", handlers.Checkpoint.GetLatest)
        authGrp.GET("/chapters/:id/checkpoints/:checkpointId", handlers.Checkpoint.GetByID)
        authGrp.POST("/chapters/:id/checkpoints/:checkpointId/restore", handlers.Checkpoint.Restore)
        authGrp.DELETE("/chapters/:id/checkpoints/:checkpointId", handlers.Checkpoint.Delete)

        // Bookmarks (auth — folder management + bookmark toggle).
        authGrp.GET("/users/me/bookmarks/folders", handlers.Bookmark.ListFolders)
        authGrp.POST("/users/me/bookmarks/folders", handlers.Bookmark.CreateFolder)
        authGrp.PATCH("/users/me/bookmarks/folders/:id", handlers.Bookmark.RenameFolder)
        authGrp.DELETE("/users/me/bookmarks/folders/:id", handlers.Bookmark.DeleteFolder)
        authGrp.GET("/users/me/bookmarks", handlers.Bookmark.ListBookmarks)
        authGrp.POST("/books/:id/bookmark", handlers.Bookmark.Bookmark)
        authGrp.DELETE("/books/:id/bookmark", handlers.Bookmark.Unbookmark)
        authGrp.GET("/books/:id/bookmark", handlers.Bookmark.IsBookmarked)

        // Comments (mutations).
        authGrp.POST("/books/:id/comments", handlers.BookComment.Create)
        authGrp.DELETE("/books/:id/comments/:commentId", handlers.BookComment.Delete)
        authGrp.POST("/chapters/:id/comments", handlers.ChapterComment.Create)
        authGrp.DELETE("/chapters/:id/comments/:commentId", handlers.ChapterComment.Delete)
        authGrp.POST("/paragraphs/:id/comments", handlers.ParagraphComment.Create)
        authGrp.DELETE("/paragraphs/:id/comments/:commentId", handlers.ParagraphComment.Delete)

        return nil
}

// healthHandler is the liveness probe.
func healthHandler(c *gin.Context) {
        utils.OK(c, gin.H{"status": "ok"})
}

// readyHandler is the readiness probe. Pings the DB to ensure connectivity.
func readyHandler(c *gin.Context) {
        db := database.GetDB()
        sqlDB, err := db.DB()
        if err != nil {
                utils.JSON(c, http.StatusServiceUnavailable, gin.H{"status": "unavailable"})
                return
        }
        if err := sqlDB.PingContext(c.Request.Context()); err != nil {
                utils.JSON(c, http.StatusServiceUnavailable, gin.H{"status": "unavailable"})
                return
        }
        utils.OK(c, gin.H{"status": "ready"})
}

// wrapDeleteAccount orchestrates the multi-domain cleanup for DELETE /users/me:
// it first delegates to user.Handler.DeleteAccount (which verifies the
// password, soft-deletes the user and revokes every session + refresh token),
// then — only on a 2xx response — calls follower.Service.UnfollowAll to remove
// every follow relationship (in either direction) for the deleted user, AND
// like.Service.DeleteAllForUser to remove every like the user cast.
// (Now split into booklike.Service.DeleteAllForUser + chapterupvote.Service.DeleteAllForUser.)
func wrapDeleteAccount(h *Handlers) gin.HandlerFunc {
        return func(c *gin.Context) {
                h.User.DeleteAccount(c)
                if c.Writer.Status() >= 300 {
                        return
                }
                userID := middleware.UserID(c)
                if userID == "" {
                        return
                }
                // Follower cleanup (best-effort).
                if h.followerSvc != nil {
                        if err := h.followerSvc.UnfollowAll(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "follower cleanup failed")
                        }
                }
                // Like cleanup (best-effort) — both book likes + chapter upvotes.
                if h.bookLikeSvc != nil {
                        if err := h.bookLikeSvc.DeleteAllForUser(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "book like cleanup failed")
                        }
                }
                if h.chapterUpvoteSvc != nil {
                        if err := h.chapterUpvoteSvc.DeleteAllForUser(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "chapter upvote cleanup failed")
                        }
                }
                // Bookmark cleanup (best-effort).
                if h.bookmarkSvc != nil {
                        if err := h.bookmarkSvc.DeleteAllForUser(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "bookmark cleanup failed")
                        }
                }
                // Rating cleanup (best-effort). The denormalized rating_count +
                // rating_sum on affected books are NOT adjusted here (the affected
                // targets span many rows; reconciliation via COUNT(*) + SUM(*)
                // remains authoritative).
                if h.ratingSvc != nil {
                        if _, err := h.ratingSvc.DeleteAllForUser(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "rating cleanup failed")
                        }
                }
                // Chapter comment cleanup (best-effort).
                if h.chapterCommentSvc != nil {
                        if err := h.chapterCommentSvc.DeleteAllForUser(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "chapter comment cleanup failed")
                        }
                }
        }
}
