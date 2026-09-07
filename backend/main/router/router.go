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
// in an auth-gated group that runs RequireAuth → SessionGuard before the handler.
func RegisterRoutes(r *gin.Engine, deps *Deps, repos *Repos, handlers *Handlers) error {
        if r == nil || deps == nil || handlers == nil {
                return fmt.Errorf("router: nil arg to RegisterRoutes")
        }
        _ = repos

        // --- Public (no auth) routes ---
        r.GET("/api/v1/health", healthHandler)
        r.GET("/api/v1/ready", readyHandler)
        r.GET("/api/v1/csrf/token", deps.CSRFMiddleware.IssueToken)

        // Auth (login / register / refresh are public; logout is auth-gated).
        r.POST("/api/v1/auth/register", handlers.User.Register)
        r.POST("/api/v1/auth/login", handlers.User.Login)
        r.POST("/api/v1/auth/refresh", handlers.User.Refresh)

        // Auth — email verification + password reset (public flows).
        r.POST("/api/v1/auth/verify-email", handlers.User.VerifyEmail)
        r.POST("/api/v1/auth/forgot-password", handlers.User.ForgotPassword)
        r.POST("/api/v1/auth/reset-password", handlers.User.ResetPassword)

        // Books (public reads).
        r.GET("/api/v1/books", deps.AuthMiddleware.OptionalAuth(), handlers.Book.ListPublic)
        r.GET("/api/v1/books/search", deps.AuthMiddleware.OptionalAuth(), handlers.Book.Search)
        r.GET("/api/v1/books/:id", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.Book.GetByID)

        // Users (public profile + listings).
        r.GET("/api/v1/users/:username", handlers.User.GetPublicProfile)
        r.GET("/api/v1/users/:username/books", deps.AuthMiddleware.OptionalAuth(), handlers.Book.ListByAuthor)
        r.GET("/api/v1/users/:username/followers", handlers.Follower.ListFollowers)
        r.GET("/api/v1/users/:username/following", handlers.Follower.ListFollowing)

        // Chapters (public reads).
        r.GET("/api/v1/chapters/:id", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityChapter, "id"), handlers.Chapter.GetByID)
        r.GET("/api/v1/books/:id/chapters", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.Chapter.ListByBook)

        // Arcs (public reads).
        r.GET("/api/v1/arcs/:id", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityArc, "id"), handlers.Arc.GetByID)
        r.GET("/api/v1/books/:id/arcs", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.Arc.ListByBook)

        // Characters (public reads).
        r.GET("/api/v1/books/:id/characters", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.Character.ListByBook)

        // Paragraphs (public reads).
        r.GET("/api/v1/chapters/:id/paragraphs", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityChapter, "id"), handlers.Paragraph.ListByChapter)
        r.GET("/api/v1/paragraphs/:id", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityParagraph, "id"), handlers.Paragraph.GetByID)

        // Comments (public reads).
        r.GET("/api/v1/books/:id/comments", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.BookComment.ListByBook)
        r.GET("/api/v1/books/:id/comments/:commentId/replies", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.BookComment.ListReplies)
        r.GET("/api/v1/chapters/:id/comments", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityChapter, "id"), handlers.ChapterComment.ListByChapter)
        r.GET("/api/v1/chapters/:id/comments/:commentId/replies", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityChapter, "id"), handlers.ChapterComment.ListReplies)
        r.GET("/api/v1/paragraphs/:id/comments", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityParagraph, "id"), handlers.ParagraphComment.ListByParagraph)
        r.GET("/api/v1/paragraphs/:id/comments/:commentId/replies", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityParagraph, "id"), handlers.ParagraphComment.ListReplies)

        // Like (For Books) and Upvote (For Chapters).
        r.GET("/api/v1/books/:id/likes", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.BookLike.Count)
        r.GET("/api/v1/chapters/:id/upvotes", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityChapter, "id"), handlers.ChapterUpvote.CountUpvotes)

        // Comment likes (public count reads).
        r.GET("/api/v1/books/:id/comments/:commentId/likes", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.BookCommentLike.Count)
        r.GET("/api/v1/chapters/:id/comments/:commentId/likes", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityChapter, "id"), handlers.ChapterCommentLike.Count)
        r.GET("/api/v1/paragraphs/:id/comments/:commentId/likes", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityParagraph, "id"), handlers.ParagraphCommentLike.Count)

        // Ratings (public stats reads).
        r.GET("/api/v1/books/:id/ratings", deps.AuthMiddleware.OptionalAuth(), handlers.adultGuard.Guard(middleware.AdultEntityBook, "id"), handlers.Rating.GetBookStats)

        // Categories (public reads; the books listing is viewer-aware).
        r.GET("/api/v1/categories", handlers.Category.List)
        r.GET("/api/v1/categories/:slug", handlers.Category.GetBySlug)
        r.GET("/api/v1/categories/:slug/books", deps.AuthMiddleware.OptionalAuth(), handlers.Book.ListByCategory)

        // Tags (public reads).
        r.GET("/api/v1/tags", handlers.Tag.List)
        r.GET("/api/v1/tags/search", handlers.Tag.Search)
        r.GET("/api/v1/tags/:slug", handlers.Tag.GetBySlug)
        r.GET("/api/v1/tags/:slug/books", deps.AuthMiddleware.OptionalAuth(), handlers.Book.ListByTag)

        // --- Authenticated routes (RequireAuth → SessionGuard → handler) ---
        authGrp := r.Group("/")
        authGrp.Use(deps.AuthMiddleware.RequireAuth())
        authGrp.Use(deps.SessionGuard.Enforce())

        // Auth (logout + Email Verification).
        authGrp.POST("/api/v1/auth/logout", handlers.User.Logout)
        authGrp.POST("/api/v1/auth/send-verification", handlers.User.SendVerification)

        // Users (self-management).
        authGrp.GET("/api/v1/users/me", handlers.User.GetProfile)
        authGrp.PATCH("/api/v1/users/me", handlers.User.UpdateProfile)
        authGrp.POST("/api/v1/users/me/avatar", handlers.User.UploadAvatar)
        authGrp.DELETE("/api/v1/users/me/avatar", handlers.User.DeleteAvatar)
        authGrp.POST("/api/v1/users/me/cover", handlers.User.UploadCoverProfile)
        authGrp.DELETE("/api/v1/users/me/cover", handlers.User.DeleteCoverProfile)
        authGrp.POST("/api/v1/users/me/password", handlers.User.ChangePassword)
        authGrp.POST("/api/v1/users/me/email", handlers.User.ChangeEmail)
        authGrp.DELETE("/api/v1/users/me", wrapDeleteAccount(handlers))

        // Book (Sets Complete / Incomplete) (auth — toggle + status check).
        authGrp.PATCH("/api/v1/books/:id/complete", handlers.Book.Complete)

        // Adult Mode (18+) On/Off (auth — owner-only; empty body toggles,
        authGrp.PATCH("/api/v1/books/:id/adult-mode", handlers.Book.AdultMode)

        // Books (mutations).
        authGrp.POST("/api/v1/books", handlers.Book.Create)
        authGrp.PATCH("/api/v1/books/:id", handlers.Book.Update)
        authGrp.DELETE("/api/v1/books/:id", handlers.Book.Delete)
        authGrp.POST("/api/v1/books/:id/cover", handlers.Book.UploadCover)
        authGrp.DELETE("/api/v1/books/:id/cover", handlers.Book.DeleteCover)
        authGrp.DELETE("/api/v1/books/:id/tags/:slug", handlers.Book.RemoveTag)

        // Chapters (mutations).
        authGrp.POST("/api/v1/books/:id/chapters", handlers.Chapter.Create)
        authGrp.PATCH("/api/v1/chapters/:id", handlers.Chapter.Update)
        authGrp.DELETE("/api/v1/chapters/:id", handlers.Chapter.Delete)
        authGrp.POST("/api/v1/books/:id/chapters/reorder", handlers.Chapter.Reorder)

        // Paragraphs (mutations).
        authGrp.POST("/api/v1/chapters/:id/paragraphs", handlers.Paragraph.Create)
        authGrp.POST("/api/v1/chapters/:id/paragraphs/bulk", handlers.Paragraph.BulkCreate)
        authGrp.POST("/api/v1/chapters/:id/paragraphs/media", handlers.Paragraph.CreateMedia)
        authGrp.PATCH("/api/v1/paragraphs/:id", handlers.Paragraph.Update)
        authGrp.PATCH("/api/v1/paragraphs/:id/media", handlers.Paragraph.UpdateMedia)
        authGrp.DELETE("/api/v1/paragraphs/:id", handlers.Paragraph.Delete)

        // Arcs (mutations).
        authGrp.POST("/api/v1/books/:id/arcs", handlers.Arc.Create)
        authGrp.PATCH("/api/v1/arcs/:id", handlers.Arc.Update)
        authGrp.DELETE("/api/v1/arcs/:id", handlers.Arc.Delete)
        authGrp.POST("/api/v1/books/:id/arcs/reorder", handlers.Arc.Reorder)

        // Characters (mutations + photo management).
        authGrp.POST("/api/v1/books/:id/characters", handlers.Character.Create)
        authGrp.PATCH("/api/v1/characters/:id", handlers.Character.Update)
        authGrp.DELETE("/api/v1/characters/:id", handlers.Character.Delete)
        authGrp.POST("/api/v1/characters/:id/photo", handlers.Character.UploadPhoto)
        authGrp.DELETE("/api/v1/characters/:id/photo", handlers.Character.DeletePhoto)

        // Followers (mutations + IsFollowing).
        authGrp.POST("/api/v1/users/:username/follow", handlers.Follower.Follow)
        authGrp.DELETE("/api/v1/users/:username/follow", handlers.Follower.Unfollow)
        authGrp.GET("/api/v1/users/:username/follow", handlers.Follower.IsFollowing)

        // Tag click tracking.
        authGrp.POST("/api/v1/tags/:slug/click", handlers.Tag.Click)

        // Likes (For Books) And Upvote (For Chapters) (auth — toggle + status check).
        authGrp.POST("/api/v1/books/:id/like", handlers.BookLike.Like)
        authGrp.DELETE("/api/v1/books/:id/like", handlers.BookLike.Unlike)
        authGrp.GET("/api/v1/books/:id/like", handlers.BookLike.HasLiked)
        authGrp.POST("/api/v1/chapters/:id/upvote", handlers.ChapterUpvote.Upvote)
        authGrp.DELETE("/api/v1/chapters/:id/upvote", handlers.ChapterUpvote.RemoveUpvote)
        authGrp.GET("/api/v1/chapters/:id/upvote", handlers.ChapterUpvote.HasUpvoted)

        // Ratings (auth — set / get-my / delete).
        authGrp.POST("/api/v1/books/:id/rating", handlers.Rating.Rate)
        authGrp.GET("/api/v1/books/:id/rating", handlers.Rating.GetMyRating)
        authGrp.DELETE("/api/v1/books/:id/rating", handlers.Rating.DeleteRating)

        // Chapter cover (auth — upload / delete).
        authGrp.POST("/api/v1/chapters/:id/cover", handlers.Chapter.UploadCover)
        authGrp.DELETE("/api/v1/chapters/:id/cover", handlers.Chapter.DeleteCover)

        // Chapter checkpoints / autosave / version history (auth).
        authGrp.POST("/api/v1/chapters/:id/checkpoints", handlers.Checkpoint.Create)
        authGrp.GET("/api/v1/chapters/:id/checkpoints", handlers.Checkpoint.List)
        authGrp.GET("/api/v1/chapters/:id/checkpoints/latest", handlers.Checkpoint.GetLatest)
        authGrp.GET("/api/v1/chapters/:id/checkpoints/:checkpointId", handlers.Checkpoint.GetByID)
        authGrp.POST("/api/v1/chapters/:id/checkpoints/:checkpointId/restore", handlers.Checkpoint.Restore)
        authGrp.DELETE("/api/v1/chapters/:id/checkpoints/:checkpointId", handlers.Checkpoint.Delete)

        // Bookmarks (auth — folder management + bookmark toggle).
        authGrp.GET("/api/v1/users/me/bookmarks/folders", handlers.Bookmark.ListFolders)
        authGrp.POST("/api/v1/users/me/bookmarks/folders", handlers.Bookmark.CreateFolder)
        authGrp.PATCH("/api/v1/users/me/bookmarks/folders/:id", handlers.Bookmark.RenameFolder)
        authGrp.DELETE("/api/v1/users/me/bookmarks/folders/:id", handlers.Bookmark.DeleteFolder)
        authGrp.GET("/api/v1/users/me/bookmarks", handlers.Bookmark.ListBookmarks)
        authGrp.POST("/api/v1/books/:id/bookmark", handlers.Bookmark.Bookmark)
        authGrp.DELETE("/api/v1/books/:id/bookmark", handlers.Bookmark.Unbookmark)
        authGrp.GET("/api/v1/books/:id/bookmark", handlers.Bookmark.IsBookmarked)

        // Comments (mutations).
        authGrp.POST("/api/v1/books/:id/comments", handlers.BookComment.Create)
        authGrp.DELETE("/api/v1/books/:id/comments/:commentId", handlers.BookComment.Delete)
        authGrp.POST("/api/v1/chapters/:id/comments", handlers.ChapterComment.Create)
        authGrp.DELETE("/api/v1/chapters/:id/comments/:commentId", handlers.ChapterComment.Delete)
        authGrp.POST("/api/v1/paragraphs/:id/comments", handlers.ParagraphComment.Create)
        authGrp.DELETE("/api/v1/paragraphs/:id/comments/:commentId", handlers.ParagraphComment.Delete)

        // Comment likes (auth — toggle + status check).
        authGrp.POST("/api/v1/books/:id/comments/:commentId/like", handlers.BookCommentLike.Like)
        authGrp.DELETE("/api/v1/books/:id/comments/:commentId/like", handlers.BookCommentLike.Unlike)
        authGrp.GET("/api/v1/books/:id/comments/:commentId/like", handlers.BookCommentLike.HasLiked)
        authGrp.POST("/api/v1/chapters/:id/comments/:commentId/like", handlers.ChapterCommentLike.Like)
        authGrp.DELETE("/api/v1/chapters/:id/comments/:commentId/like", handlers.ChapterCommentLike.Unlike)
        authGrp.GET("/api/v1/chapters/:id/comments/:commentId/like", handlers.ChapterCommentLike.HasLiked)
        authGrp.POST("/api/v1/paragraphs/:id/comments/:commentId/like", handlers.ParagraphCommentLike.Like)
        authGrp.DELETE("/api/v1/paragraphs/:id/comments/:commentId/like", handlers.ParagraphCommentLike.Unlike)
        authGrp.GET("/api/v1/paragraphs/:id/comments/:commentId/like", handlers.ParagraphCommentLike.HasLiked)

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
                // Rating cleanup (best-effort).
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
                // Comment like cleanup (best-effort) — single call covers all types.
                if h.commentLikeSvc != nil {
                        if err := h.commentLikeSvc.DeleteAllForUser(c.Request.Context(), userID); err != nil {
                                c.Header("X-Cleanup-Warning", "comment like cleanup failed")
                        }
                }
        }
}
