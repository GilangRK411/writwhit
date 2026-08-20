// Package router — repos.go defines the Repos + Handlers aggregates and their
// builders (BuildRepos + BuildHandlers). BuildHandlers wires every controller
// service + handler + cross-domain resolver adapter — this is the single
// place where the dependency graph is assembled.
package router

import (
        "context"
        "fmt"

        "github.com/writwhit/backend/main/controller/arc"
        "github.com/writwhit/backend/main/controller/book"
        "github.com/writwhit/backend/main/controller/bookfollower"
        "github.com/writwhit/backend/main/controller/booklike"
        "github.com/writwhit/backend/main/controller/category"
        "github.com/writwhit/backend/main/controller/chapter"
        "github.com/writwhit/backend/main/controller/chapterlike"
        "github.com/writwhit/backend/main/controller/userfollower"
        "github.com/writwhit/backend/main/controller/paragraph"
        "github.com/writwhit/backend/main/controller/rating"
        "github.com/writwhit/backend/main/controller/tag"
        "github.com/writwhit/backend/main/controller/user"
        "github.com/writwhit/backend/main/security/session"
        "gorm.io/gorm"
)

// Repos aggregates every controller repository. Constructed by BuildRepos.
type Repos struct {
        User          user.Repository
        Book          book.Repository
        Chapter       chapter.Repository
        Paragraph     paragraph.Repository
        Arc           arc.Repository
        Follower      follower.Repository
        Category      category.Repository
        Tag           tag.Repository
        BookLike      booklike.Repository
        ChapterLike   chapterlike.Repository
        Rating        rating.Repository
        BookFollower  bookfollower.Repository
}

// Handlers aggregates every controller handler. Constructed by BuildHandlers.
type Handlers struct {
        User      *user.Handler
        Book      *book.Handler
        Chapter   *chapter.Handler
        Paragraph *paragraph.Handler
        Arc       *arc.Handler
        Follower  *follower.Handler
        Category      *category.Handler
        Tag           *tag.Handler
        BookLike      *booklike.Handler
        ChapterLike   *chapterlike.Handler
        Rating        *rating.Handler
        BookFollower  *bookfollower.Handler

        // followerSvc is held alongside the follower handler so the
        // DELETE /users/me route can orchestrate follower cleanup after a
        // successful account deletion (user.Service.DeleteAccount deliberately
        // does NOT call follower.UnfollowAll to avoid an import cycle).
        followerSvc *follower.Service

        // categorySvc is held so app.New can call Seed() on startup.
        categorySvc *category.Service

        // likeSvc is held so the wiring layer can orchestrate like cleanup on
        // account / book deletion.
        bookLikeSvc *booklike.Service

        // chapterLikeSvc is held so the wiring layer can orchestrate like cleanup
        // on account / chapter deletion.
        chapterLikeSvc *chapterlike.Service

        // ratingSvc is held so the wiring layer can orchestrate rating cleanup on
        // account / book deletion.
        ratingSvc *rating.Service

        // bookFollowerSvc is held so the wiring layer can orchestrate book-follow
        // cleanup on account / book deletion.
        bookFollowerSvc *bookfollower.Service
}

// BuildRepos constructs all repositories from db. db may be nil, in which
// case each controller falls back to database.GetDB() (the package-level
// singleton populated by database.Connect).
func BuildRepos(db *gorm.DB) *Repos {
        return &Repos{
                User:      user.NewRepository(db),
                Book:      book.NewRepository(db),
                Chapter:   chapter.NewRepository(db),
                Paragraph: paragraph.NewRepository(db),
                Arc:       arc.NewRepository(db),
                Follower:  follower.NewRepository(db),
                Category:  category.NewRepository(db),
                Tag:           tag.NewRepository(db),
                BookLike:      booklike.NewRepository(db),
                ChapterLike:   chapterlike.NewRepository(db),
                Rating:        rating.NewRepository(db),
                BookFollower:  bookfollower.NewRepository(db),
        }
}

// BuildHandlers constructs all services + handlers from deps + repos and
// wires the cross-domain resolver adapters. The same *session.Store instance
// (held in deps.SessionStore) is shared across the session Manager, the
// refresh-token manager and user.NewService so logout / delete-account
// rotate the refresh-token allowlist coherently.
func BuildHandlers(deps *Deps, repos *Repos) (*Handlers, error) {
        if deps == nil || repos == nil {
                return nil, fmt.Errorf("router: nil deps or repos")
        }
        log := deps.Logger

        // --- Cross-domain resolver adapters ---
        bookAuthorResolver := &bookAuthorResolverAdapter{books: repos.Book}
        chapterAuthorResolver := &chapterAuthorResolverAdapter{
                chapters: repos.Chapter,
                books:    repos.Book,
        }
        authorNameResolver := &bookAuthorNameAdapter{users: repos.User}
        userIDResolver := &userIDResolverAdapter{users: repos.User}
        bookChapterCount := &bookChapterCountAdapter{books: repos.Book}
        chapterWordCount := &chapterWordCountAdapter{chapters: repos.Chapter}

        // --- Services ---
        userSvc := user.NewService(
                repos.User,
                deps.AccessTokenManager,
                deps.RefreshTokenManager,
                deps.IDTokenManager,
                deps.SessionMgr,
                deps.SessionStore,
                log,
        ).WithRefreshCookie(
                deps.Cfg.Session.RefreshCookieName,
                deps.Cfg.Session.Secure,
                true,
                session.SameSiteFromString(deps.Cfg.Session.SameSite),
                deps.Cfg.Session.MaxAge,
        ).SetFailedLoginTracker(deps.FailedLoginTracker).
                SetStorage(deps.Storage)

        categorySvc := category.NewService(repos.Category, log)
        tagSvc := tag.NewService(repos.Tag, log)

        // Adapter structs that satisfy book.CategoryResolver / book.TagResolver.
        // Constructed AFTER categorySvc/tagSvc (they wrap the services) but BEFORE
        // bookSvc (which needs them wired as resolvers).
        categoryResolver := &categoryResolverAdapter{svc: categorySvc}
        tagResolver := &tagResolverAdapter{svc: tagSvc}

        bookLikeSvc := booklike.NewService(repos.BookLike, nil, log).SetAdjuster(&likeCountAdjusterAdapter{
                books: repos.Book,
        })

        chapterLikeSvc := chapterlike.NewService(repos.ChapterLike, nil, log).SetAdjuster(&chapterLikeAdjusterAdapter{
                chapters: repos.Chapter,
        })

        ratingSvc := rating.NewService(repos.Rating, nil, log).SetAdjuster(&ratingAdjusterAdapter{
                books: repos.Book,
        })

        bookSvc := book.NewService(repos.Book, authorNameResolver, log).
                SetStorage(deps.Storage).
                SetCategoryResolver(categoryResolver).
                SetTagResolver(tagResolver).
                SetLikeService(bookLikeSvc).
                SetRatingService(ratingSvc)

        chapterSvc := chapter.NewService(repos.Chapter, bookAuthorResolver, bookChapterCount, log).
                SetLikeService(chapterLikeSvc)

        paragraphSvc := paragraph.NewService(repos.Paragraph, chapterAuthorResolver, chapterWordCount, log).SetStorage(deps.Storage)

        arcSvc := arc.NewService(repos.Arc, bookAuthorResolver, log)

        followerSvc := follower.NewService(repos.Follower, repos.User, log)

        bookFollowerSvc := bookfollower.NewService(repos.BookFollower, log)

        // --- Handlers ---
        userH := user.NewHandler(userSvc, log)
        bookH := book.NewHandler(bookSvc, log).WithUserIDResolver(userIDResolver)
        chapterH := chapter.NewHandler(chapterSvc, log)
        paragraphH := paragraph.NewHandler(paragraphSvc, log)
        arcH := arc.NewHandler(arcSvc, log)
        followerH := follower.NewHandler(followerSvc, log)
        categoryH := category.NewHandler(categorySvc, log)
        tagH := tag.NewHandler(tagSvc, log)
        bookLikeH := booklike.NewHandler(bookLikeSvc, log)
        chapterLikeH := chapterlike.NewHandler(chapterLikeSvc, log)
        ratingH := rating.NewHandler(ratingSvc, log)
        bookFollowerH := bookfollower.NewHandler(bookFollowerSvc, log)

        countsProvider := &countsProviderAdapter{
                followers: followerSvc,
                books:     repos.Book,
        }
        userH = userH.WithCountsProvider(countsProvider)

        return &Handlers{
                User:        userH,
                Book:        bookH,
                Chapter:     chapterH,
                Paragraph:   paragraphH,
                Arc:         arcH,
                Follower:    followerH,
                Category:    categoryH,
                Tag:         tagH,
                BookLike:      bookLikeH,
                ChapterLike:   chapterLikeH,
                Rating:        ratingH,
                BookFollower:  bookFollowerH,
                followerSvc:   followerSvc,
                categorySvc:   categorySvc,
                bookLikeSvc:   bookLikeSvc,
                chapterLikeSvc: chapterLikeSvc,
                ratingSvc:     ratingSvc,
                bookFollowerSvc: bookFollowerSvc,
        }, nil
}

// SeedCategories calls categorySvc.Seed() to insert predefined categories.
// Called by app.New after BuildHandlers.
func SeedCategories(h *Handlers) error {
        if h == nil || h.categorySvc == nil {
                return nil
        }
        return h.categorySvc.Seed(context.Background())
}
