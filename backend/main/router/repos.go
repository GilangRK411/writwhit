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
        "github.com/writwhit/backend/main/modules/bookstatistics"
        "github.com/writwhit/backend/main/modules/authtoken"
        "github.com/writwhit/backend/main/modules/userprivacy"
        "github.com/writwhit/backend/main/modules/chapterstatistics"
        "github.com/writwhit/backend/main/controller/bookcharacter"
        "github.com/writwhit/backend/main/controller/booklike"
        "github.com/writwhit/backend/main/controller/bookmark"
        "github.com/writwhit/backend/main/controller/category"
        "github.com/writwhit/backend/main/controller/checkpoint"
        "github.com/writwhit/backend/main/controller/chapter"
        "github.com/writwhit/backend/main/controller/chaptercomment"
        "github.com/writwhit/backend/main/controller/chapterupvote"
        "github.com/writwhit/backend/main/controller/userfollower"
        "github.com/writwhit/backend/main/controller/paragraph"
        "github.com/writwhit/backend/main/controller/bookcomment"
        "github.com/writwhit/backend/main/controller/paragraphcomment"
        "github.com/writwhit/backend/main/controller/commentlike"
        "github.com/writwhit/backend/main/controller/rating"
        "github.com/writwhit/backend/main/controller/tag"
        "github.com/writwhit/backend/main/controller/user"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/event/handlers"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/security/session"
        "gorm.io/gorm"
)

// Repos aggregates every controller repository. Constructed by BuildRepos.
type Repos struct {
        User           user.Repository
        Book           book.Repository
        Chapter        chapter.Repository
        Paragraph      paragraph.Repository
        Arc            arc.Repository
        Follower       follower.Repository
        Category       category.Repository
        Tag            tag.Repository
        BookLike       booklike.Repository
        ChapterUpvote  chapterupvote.Repository
        Rating         rating.Repository
        Bookmark       bookmark.Repository
        BookComment       bookcomment.Repository
        ParagraphComment  paragraphcomment.Repository
        ChapterComment    chaptercomment.Repository
        Character      bookcharacter.Repository
        CommentLike       commentlike.Repository
        Checkpoint     checkpoint.Repository
        BookStats bookstatistics.Repository
        ChapterStats chapterstatistics.Repository
        AuthToken authtoken.Repository
        Privacy  userprivacy.Repository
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
        BookLike       *booklike.Handler
        ChapterUpvote  *chapterupvote.Handler
        Rating         *rating.Handler
        Bookmark       *bookmark.Handler
        Character      *bookcharacter.Handler
        followerSvc *follower.Service
        categorySvc *category.Service
        adultGuard *middleware.AdultContentGuard
        bookLikeSvc *booklike.Service
        chapterUpvoteSvc *chapterupvote.Service
        ratingSvc *rating.Service
        bookmarkSvc *bookmark.Service
        BookComment       *bookcomment.Handler
        ParagraphComment  *paragraphcomment.Handler
        ChapterComment    *chaptercomment.Handler
        bookCommentSvc    *bookcomment.Service
        paragraphCommentSvc *paragraphcomment.Service
        chapterCommentSvc *chaptercomment.Service
        BookCommentLike      *commentlike.Handler
        ChapterCommentLike   *commentlike.Handler
        ParagraphCommentLike *commentlike.Handler
        commentLikeSvc *commentlike.Service
        characterSvc      *bookcharacter.Service
        Checkpoint     *checkpoint.Handler
        checkpointSvc    *checkpoint.Service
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
                BookLike:       booklike.NewRepository(db),
                ChapterUpvote:  chapterupvote.NewRepository(db),
                Rating:         rating.NewRepository(db),
                Bookmark:       bookmark.NewRepository(db),
                BookComment:       bookcomment.NewRepository(db),
                ParagraphComment:  paragraphcomment.NewRepository(db),
                ChapterComment:    chaptercomment.NewRepository(db),
                CommentLike:       commentlike.NewRepository(db),
                Character:      bookcharacter.NewRepository(db),
                Checkpoint:     checkpoint.NewRepository(db),
                BookStats:      bookstatistics.NewRepository(db),
                ChapterStats:   chapterstatistics.NewRepository(db),
                AuthToken:       authtoken.NewRepository(db),
                Privacy:         userprivacy.NewRepository(db),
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
        bookChapterCount := &bookChapterCountAdapter{stats: repos.BookStats}
        chapterWordCount := &wordCountRecomputerAdapter{
                paragraphs:   repos.Paragraph,
                chapters:     repos.Chapter,
                chapterStats: repos.ChapterStats,
                bookStats:    repos.BookStats,
        }

        // viewerAdult resolves 18+ eligibility from the user's birth date.
        viewerAdult := &viewerAdultPolicyAdapter{users: repos.User}

        // adultEntities maps route entities.
        adultEntities := &adultEntityResolverAdapter{
                books:      repos.Book,
                chapters:   repos.Chapter,
                arcs:       repos.Arc,
                paragraphs: repos.Paragraph,
        }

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
                SetStorage(deps.Storage).
                SetAuthTokenRepo(repos.AuthToken).
                SetPrivacyRepo(repos.Privacy).
                SetMailer(deps.Mailer).
                SetAuthConfig(
                        deps.Cfg.Auth.AppBaseURL,
                        deps.Cfg.Auth.EmailVerifyTokenTTL,
                        deps.Cfg.Auth.PasswordResetTokenTTL,
                        deps.Cfg.Auth.ResendCooldown,
                )

        categorySvc := category.NewService(repos.Category, log)
        tagSvc := tag.NewService(repos.Tag, log)

        categoryResolver := &categoryResolverAdapter{svc: categorySvc}
        tagResolver := &tagResolverAdapter{svc: tagSvc}

        bookLikeSvc := booklike.NewService(repos.BookLike, log).SetEventPublisher(deps.EventPublisher)

        chapterUpvoteSvc := chapterupvote.NewService(repos.ChapterUpvote, nil, log).SetAdjuster(&chapterUpvoteAdjusterAdapter{
                stats: repos.ChapterStats,
        })

        ratingSvc := rating.NewService(repos.Rating, log).SetEventPublisher(deps.EventPublisher)

        bookmarkSvc := bookmark.NewService(repos.Bookmark, log).SetEventPublisher(deps.EventPublisher)

        commentUserResolver := &commentUserResolverAdapter{users: repos.User}

        bookCommentSvc := bookcomment.NewService(repos.BookComment, nil, log).SetAdjuster(&bookCommentCountAdjusterAdapter{
                stats: repos.BookStats,
        }).SetUserResolver(commentUserResolver)

        paragraphCommentSvc := paragraphcomment.NewService(repos.ParagraphComment, nil, log).SetAdjuster(&paragraphCommentCountAdjusterAdapter{
                paragraphs: repos.Paragraph,
        }).SetUserResolver(commentUserResolver)

        chapterCommentSvc := chaptercomment.NewService(repos.ChapterComment, nil, log).SetAdjuster(&chapterCommentCountAdjusterAdapter{
                stats: repos.ChapterStats,
        }).SetUserResolver(commentUserResolver)

        commentLikeSvc := commentlike.NewService(repos.CommentLike, nil, log).SetAdjuster(&commentLikeCountAdjusterAdapter{
                bookComments:     repos.BookComment,
                chapterComments:  repos.ChapterComment,
                paragraphComments: repos.ParagraphComment,
        })


        bookSvc := book.NewService(repos.Book, authorNameResolver, log).
                SetStorage(deps.Storage).
                SetCategoryResolver(categoryResolver).
                SetTagResolver(tagResolver).
                SetViewerPolicy(viewerAdult).
                SetLikeService(bookLikeSvc).
                SetRatingService(ratingSvc).
                SetStatisticsFetcher(&statisticsFetcherAdapter{stats: repos.BookStats})

        bookmarkSvc.SetBookRepo(&bookmarkBookFetcherAdapter{books: bookSvc})
        chapterSvc := chapter.NewService(repos.Chapter, bookAuthorResolver, bookChapterCount, log).
                SetLikeService(chapterUpvoteSvc).
                SetStorage(deps.Storage).
                SetStatisticsFetcher(&chapterStatisticsFetcherAdapter{stats: repos.ChapterStats})

        paragraphSvc := paragraph.NewService(repos.Paragraph, chapterAuthorResolver, chapterWordCount, log).SetStorage(deps.Storage)

        arcSvc := arc.NewService(repos.Arc, bookAuthorResolver, log)

        characterSvc := bookcharacter.NewService(repos.Character, bookAuthorResolver, log).SetStorage(deps.Storage)

        followerSvc := follower.NewService(repos.Follower, repos.User, log).SetEventPublisher(deps.EventPublisher).SetListPrivacyChecker(&followerListPrivacyCheckerAdapter{privacy: repos.Privacy})

        // Checkpoint service and handler
        chapterSnapshotter := &chapterSnapshotterAdapter{chapters: repos.Chapter}
        paragraphSnapshotter := &paragraphSnapshotterAdapter{}

        checkpointSvc := checkpoint.NewService(
                repos.Checkpoint,
                chapterSnapshotter,
                paragraphSnapshotter,
                chapterAuthorResolver,
                log,
        ).SetWordCountUpdater(chapterWordCount)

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
        chapterUpvoteH := chapterupvote.NewHandler(chapterUpvoteSvc, log)
        ratingH := rating.NewHandler(ratingSvc, log)
        bookmarkH := bookmark.NewHandler(bookmarkSvc, log)
        bookCommentH := bookcomment.NewHandler(bookCommentSvc, log)
        paragraphCommentH := paragraphcomment.NewHandler(paragraphCommentSvc, log)
        chapterCommentH := chaptercomment.NewHandler(chapterCommentSvc, log)
        bookCommentLikeH := commentlike.NewHandler(commentLikeSvc, commentlike.CommentTypeBook, log)
        chapterCommentLikeH := commentlike.NewHandler(commentLikeSvc, commentlike.CommentTypeChapter, log)
        paragraphCommentLikeH := commentlike.NewHandler(commentLikeSvc, commentlike.CommentTypeParagraph, log)
        characterH := bookcharacter.NewHandler(characterSvc, log)
        checkpointH := checkpoint.NewHandler(checkpointSvc, log)

        countsProvider := &countsProviderAdapter{
                followers: followerSvc,
                books:     repos.Book,
        }
        userH = userH.WithCountsProvider(countsProvider)

        eventRecorder := handlers.NewRecorder(database.GetDB())
        deps.EventBus.SubscribeAll(eventRecorder.Handle)
        eventAggregator := handlers.NewAggregator(repos.BookStats, repos.ChapterStats)
        eventAggregator.RegisterAll(deps.EventBus)

        return &Handlers{
                User:        userH,
                Book:        bookH,
                Chapter:     chapterH,
                Paragraph:   paragraphH,
                Arc:         arcH,
                Follower:    followerH,
                Category:    categoryH,
                Tag:         tagH,
                BookLike:       bookLikeH,
                ChapterUpvote:  chapterUpvoteH,
                Rating:         ratingH,
                Bookmark:       bookmarkH,
                followerSvc:    followerSvc,
                categorySvc:    categorySvc,
                adultGuard:     middleware.NewAdultContentGuard(adultEntities, viewerAdult),
                bookLikeSvc:    bookLikeSvc,
                chapterUpvoteSvc: chapterUpvoteSvc,
                ratingSvc:      ratingSvc,
                bookmarkSvc:    bookmarkSvc,
                BookComment:       bookCommentH,
                ParagraphComment:  paragraphCommentH,
                ChapterComment:    chapterCommentH,
                BookCommentLike:      bookCommentLikeH,
                ChapterCommentLike:   chapterCommentLikeH,
                ParagraphCommentLike: paragraphCommentLikeH,
                commentLikeSvc:       commentLikeSvc,
                bookCommentSvc:    bookCommentSvc,
                paragraphCommentSvc: paragraphCommentSvc,
                chapterCommentSvc: chapterCommentSvc,
                characterSvc:      characterSvc,
                Character:         characterH,
                Checkpoint:         checkpointH,
                checkpointSvc:      checkpointSvc,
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
