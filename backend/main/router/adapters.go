// Package router — adapters.go defines the cross-domain resolver adapter
// structs. These implement slim interfaces declared by controller packages
// (e.g. book.BookAuthorResolver, chapter.ChapterAuthorResolver) so the
// controller packages stay free of cross-imports (the dependency graph stays
// acyclic: controllers → nothing, router → all controllers).
package router

import (
        "context"
        "errors"

        "github.com/writwhit/backend/main/controller/arc"
        "github.com/writwhit/backend/main/controller/book"
        "github.com/writwhit/backend/main/controller/bookmark"
        "github.com/writwhit/backend/main/modules/bookstatistics"
        "github.com/writwhit/backend/main/modules/chapterstatistics"
        "github.com/writwhit/backend/main/controller/category"
        "github.com/writwhit/backend/main/controller/chapter"
        "github.com/writwhit/backend/main/controller/checkpoint"
        "github.com/writwhit/backend/main/controller/userfollower"
        "github.com/writwhit/backend/main/modules/userprivacy"
        "github.com/writwhit/backend/main/controller/tag"
        "github.com/writwhit/backend/main/controller/user"
        "github.com/writwhit/backend/main/controller/paragraph"
        "github.com/writwhit/backend/main/controller/bookcomment"
        "github.com/writwhit/backend/main/controller/chaptercomment"
        "github.com/writwhit/backend/main/controller/paragraphcomment"
        "github.com/writwhit/backend/main/controller/commentlike"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/middleware"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// bookAuthorResolverAdapter resolves bookID → AuthorID. Satisfies both
// chapter.BookAuthorResolver and arc.BookAuthorResolver (structurally identical).
type bookAuthorResolverAdapter struct {
        books book.Repository
}

func (a *bookAuthorResolverAdapter) BookAuthorID(ctx context.Context, bookID string) (string, error) {
        b, err := a.books.FindByID(ctx, bookID)
        if err != nil {
                return "", err
        }
        return b.AuthorID, nil
}

// chapterAuthorResolverAdapter resolves chapterID → AuthorID by composing
// chapter.Repository + book.Repository.
type chapterAuthorResolverAdapter struct {
        chapters chapter.Repository
        books    book.Repository
}

func (a *chapterAuthorResolverAdapter) ChapterAuthorID(ctx context.Context, chapterID string) (string, error) {
        ch, err := a.chapters.FindByID(ctx, chapterID)
        if err != nil {
                return "", err
        }
        b, err := a.books.FindByID(ctx, ch.BookID)
        if err != nil {
                return "", err
        }
        return b.AuthorID, nil
}

// bookAuthorNameAdapter resolves userID → display name (falls back to Username).
type bookAuthorNameAdapter struct {
        users user.Repository
}

func (a *bookAuthorNameAdapter) AuthorName(ctx context.Context, userID string) (string, error) {
        u, err := a.users.FindByID(ctx, userID)
        if err != nil {
                return "", err
        }
        if u.DisplayName != "" {
                return u.DisplayName, nil
        }
        return u.Username, nil
}

// AuthorUsername returns the user's username (the canonical handle).
func (a *bookAuthorNameAdapter) AuthorUsername(ctx context.Context, userID string) (string, error) {
        u, err := a.users.FindByID(ctx, userID)
        if err != nil {
                return "", err
        }
        return u.Username, nil
}

// AuthorPicture returns the user's avatar URL (empty string when the user has
// no avatar set — the frontend should render a default placeholder).
func (a *bookAuthorNameAdapter) AuthorPicture(ctx context.Context, userID string) (string, error) {
        u, err := a.users.FindByID(ctx, userID)
        if err != nil {
                return "", err
        }
        return u.AvatarURL, nil
}

// userIDResolverAdapter resolves username (or user ID) → user ID.
type userIDResolverAdapter struct {
        users user.Repository
}

func (a *userIDResolverAdapter) ResolveUserID(ctx context.Context, identifier string) (string, error) {
        if identifier == "" {
                return "", utils.ErrBadRequest
        }
        if u, err := a.users.FindByUsername(ctx, identifier); err == nil {
                return u.ID, nil
        }
        u, err := a.users.FindByID(ctx, identifier)
        if err != nil {
                return "", err
        }
        return u.ID, nil
}

// viewerAdultPolicyAdapter resolves userID → may-view-adult (18+)
// eligibility via the user's birth date (user.IsAdult).
type viewerAdultPolicyAdapter struct {
        users user.Repository
}

func (a *viewerAdultPolicyAdapter) CanViewAdult(ctx context.Context, userID string) (bool, error) {
        if userID == "" {
                return false, nil
        }
        u, err := a.users.FindByID(ctx, userID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return false, nil
                }
                return false, err
        }
        return user.IsAdult(u.BirthDate), nil
}

// adultEntityResolverAdapter maps route entities (book / chapter / arc /
// paragraph) to their parent book's adult_mode + authorID. Satisfies
// middleware.AdultEntityResolver.
type adultEntityResolverAdapter struct {
        books      book.Repository
        chapters   chapter.Repository
        arcs       arc.Repository
        paragraphs paragraph.Repository
}

func (a *adultEntityResolverAdapter) AdultBook(ctx context.Context, kind, id string) (bool, string, error) {
        switch kind {
        case middleware.AdultEntityBook:
                b, err := a.books.FindByID(ctx, id)
                if err != nil {
                        return false, "", err
                }
                return b.AdultMode, b.AuthorID, nil
        case middleware.AdultEntityChapter:
                ch, err := a.chapters.FindByID(ctx, id)
                if err != nil {
                        return false, "", err
                }
                b, err := a.books.FindByID(ctx, ch.BookID)
                if err != nil {
                        return false, "", err
                }
                return b.AdultMode, b.AuthorID, nil
        case middleware.AdultEntityArc:
                ar, err := a.arcs.FindByID(ctx, id)
                if err != nil {
                        return false, "", err
                }
                b, err := a.books.FindByID(ctx, ar.BookID)
                if err != nil {
                        return false, "", err
                }
                return b.AdultMode, b.AuthorID, nil
        case middleware.AdultEntityParagraph:
                p, err := a.paragraphs.FindByID(ctx, id)
                if err != nil {
                        return false, "", err
                }
                ch, err := a.chapters.FindByID(ctx, p.ChapterID)
                if err != nil {
                        return false, "", err
                }
                b, err := a.books.FindByID(ctx, ch.BookID)
                if err != nil {
                        return false, "", err
                }
                return b.AdultMode, b.AuthorID, nil
        default:
                return false, "", utils.ErrBadRequest
        }
}

// bookChapterCountAdapter wraps bookstatistics.Repository to satisfy
// chapter.BookChapterCount. Chapter-count maintenance moved to book_statistics.
type bookChapterCountAdapter struct {
        stats bookstatistics.Repository
}

func (a *bookChapterCountAdapter) IncrementChapterCount(ctx context.Context, bookID string, delta int) error {
        return a.stats.IncrementChapterCount(ctx, bookID, int64(delta))
}

// wordCountRecomputerAdapter recomputes the denormalised word_count on
// chapter_statistics AND book_statistics after any paragraph mutation. It
// satisfies both paragraph.WordCountRecomputer and checkpoint.WordCountRecomputer
// (structurally identical interfaces).
//
// RecomputeForChapter:
//  1. Sum word_count across all non-deleted paragraphs in chapterID.
//  2. Ensure the chapter_statistics row exists, then set its word_count.
//  3. Resolve chapterID → bookID via chapter.Repository.
//  4. Sum word_count across all paragraphs of every chapter in that book.
//  5. Ensure the book_statistics row exists, then set its word_count.
type wordCountRecomputerAdapter struct {
        paragraphs   paragraph.Repository
        chapters     chapter.Repository
        chapterStats chapterstatistics.Repository
        bookStats    bookstatistics.Repository
}

func (a *wordCountRecomputerAdapter) RecomputeForChapter(ctx context.Context, chapterID string) error {
        if chapterID == "" {
                return nil
        }

        chapterSum, err := a.paragraphs.SumWordCountByChapter(ctx, chapterID)
        if err != nil {
                return err
        }
        if _, err := a.chapterStats.EnsureRow(ctx, chapterID); err != nil {
                return err
        }
        if err := a.chapterStats.UpdateWordCount(ctx, chapterID, chapterSum); err != nil {
                return err
        }

        ch, err := a.chapters.FindByID(ctx, chapterID)
        if err != nil {
                return nil
        }

        bookSum, err := a.paragraphs.SumWordCountByBook(ctx, ch.BookID)
        if err != nil {
                return err
        }
        if _, err := a.bookStats.EnsureRow(ctx, ch.BookID); err != nil {
                return err
        }
        return a.bookStats.UpdateWordCount(ctx, ch.BookID, bookSum)
}

// countsProviderAdapter composes follower.Service + book.Repository.
type countsProviderAdapter struct {
        followers *follower.Service
        books     book.Repository
}

func (a *countsProviderAdapter) CountsFor(ctx context.Context, userID string) (int, int, int, error) {
        followers, err := a.followers.CountFollowers(ctx, userID)
        if err != nil {
                return 0, 0, 0, err
        }
        following, err := a.followers.CountFollowing(ctx, userID)
        if err != nil {
                return 0, 0, 0, err
        }
        books, err := a.books.CountByAuthor(ctx, userID)
        if err != nil {
                return 0, 0, 0, err
        }
        return int(followers), int(following), int(books), nil
}

// categoryResolverAdapter wraps category.Service to satisfy
// book.CategoryResolver (returns IDs instead of model objects).
type categoryResolverAdapter struct {
        svc *category.Service
}

func (a *categoryResolverAdapter) ResolveBySlugs(ctx context.Context, slugs []string) ([]string, error) {
        cats, err := a.svc.ResolveBySlugs(ctx, slugs)
        if err != nil {
                return nil, err
        }
        ids := make([]string, 0, len(cats))
        for _, c := range cats {
                ids = append(ids, c.ID)
        }
        return ids, nil
}

func (a *categoryResolverAdapter) IncrementUseCount(ctx context.Context, id string, delta int) error {
        return a.svc.IncrementUseCount(ctx, id, delta)
}

// tagResolverAdapter wraps tag.Service to satisfy book.TagResolver.
type tagResolverAdapter struct {
        svc *tag.Service
}

func (a *tagResolverAdapter) ResolveByNames(ctx context.Context, names []string) ([]string, error) {
        tags, err := a.svc.ResolveByNames(ctx, names)
        if err != nil {
                return nil, err
        }
        ids := make([]string, 0, len(tags))
        for _, t := range tags {
                ids = append(ids, t.ID)
        }
        return ids, nil
}

func (a *tagResolverAdapter) IncrementUseCount(ctx context.Context, id string, delta int) error {
        return a.svc.IncrementUseCount(ctx, id, delta)
}

// chapterUpvoteAdjusterAdapter wraps chapterstatistics.Repository to satisfy chapterupvote.UpvoteCountAdjuster. 
type chapterUpvoteAdjusterAdapter struct {
        stats chapterstatistics.Repository
}

func (a *chapterUpvoteAdjusterAdapter) AdjustChapterUpvoteCount(ctx context.Context, chapterID string, delta int) error {
        if _, err := a.stats.EnsureRow(ctx, chapterID); err != nil {
                return err
        }
        return a.stats.IncrementUpvoteCount(ctx, chapterID, int64(delta))
}

// bookCommentCountAdjusterAdapter wraps bookstatistics.Repository.
// Book-comment-count maintenance moved to book_statistics.
type bookCommentCountAdjusterAdapter struct {
        stats bookstatistics.Repository
}

func (a *bookCommentCountAdjusterAdapter) AdjustBookCommentCount(ctx context.Context, bookID string, delta int) error {
        return a.stats.IncrementCommentCount(ctx, bookID, int64(delta))
}

// paragraphCommentCountAdjusterAdapter wraps paragraph.Repository.
type paragraphCommentCountAdjusterAdapter struct {
        paragraphs paragraph.Repository
}

func (a *paragraphCommentCountAdjusterAdapter) AdjustParagraphCommentCount(ctx context.Context, paragraphID string, delta int) error {
        return a.paragraphs.IncrementCommentCount(ctx, paragraphID, delta)
}

// chapterCommentCountAdjusterAdapter wraps chapterstatistics.Repository.
type chapterCommentCountAdjusterAdapter struct {
        stats chapterstatistics.Repository
}

func (a *chapterCommentCountAdjusterAdapter) AdjustChapterCommentCount(ctx context.Context, chapterID string, delta int) error {
        if _, err := a.stats.EnsureRow(ctx, chapterID); err != nil {
                return err
        }
        return a.stats.IncrementCommentCount(ctx, chapterID, int64(delta))
}

// commentLikeCountAdjusterAdapter routes like-count adjustments to the
// correct comment repo based on commentType. Satisfies
// commentlike.LikeCountAdjuster.
type commentLikeCountAdjusterAdapter struct {
        bookComments     bookcomment.Repository
        chapterComments  chaptercomment.Repository
        paragraphComments paragraphcomment.Repository
}

func (a *commentLikeCountAdjusterAdapter) AdjustCommentLikeCount(ctx context.Context, commentType string, commentID string, delta int) error {
        switch commentType {
        case commentlike.CommentTypeBook:
                return a.bookComments.IncrementLikeCount(ctx, commentID, delta)
        case commentlike.CommentTypeChapter:
                return a.chapterComments.IncrementLikeCount(ctx, commentID, delta)
        case commentlike.CommentTypeParagraph:
                return a.paragraphComments.IncrementLikeCount(ctx, commentID, delta)
        default:
                return utils.ErrBadRequest
        }
}

// -------------------------------------------------------------------
// Checkpoint adapters
// -------------------------------------------------------------------

// chapterSnapshotterAdapter satisfies checkpoint.ChapterSnapshotter.
// It loads and updates chapter metadata for checkpoint snapshots.
type chapterSnapshotterAdapter struct {
        chapters chapter.Repository
}

func (a *chapterSnapshotterAdapter) LoadChapter(ctx context.Context, chapterID string) (checkpoint.ChapterData, error) {
        ch, err := a.chapters.FindByID(ctx, chapterID)
        if err != nil {
                return checkpoint.ChapterData{}, err
        }
        return checkpoint.ChapterData{
                Title:   ch.Title,
                Summary: ch.Summary,
                ArcID:   ch.ArcID,
        }, nil
}

func (a *chapterSnapshotterAdapter) UpdateChapter(ctx context.Context, chapterID string, data checkpoint.ChapterData) error {
        ch, err := a.chapters.FindByID(ctx, chapterID)
        if err != nil {
                return err
        }
        ch.Title = data.Title
        ch.Summary = data.Summary
        ch.ArcID = data.ArcID
        return a.chapters.Update(ctx, ch)
}

// paragraphSnapshotterAdapter satisfies checkpoint.ParagraphSnapshotter.
// It loads all paragraphs for a chapter and replaces them on restore.
// Uses database.GetDB() directly for the bulk replace operation
// (hard-delete all + bulk insert in a transaction).
type paragraphSnapshotterAdapter struct{}

func (a *paragraphSnapshotterAdapter) LoadAllParagraphs(ctx context.Context, chapterID string) ([]checkpoint.ParagraphData, error) {
        db := database.GetDB()
        var paragraphs []paragraph.Paragraph
        if err := db.WithContext(ctx).
                Where("chapter_id = ?", chapterID).
                Order("\"order\" ASC, created_at ASC").
                Find(&paragraphs).Error; err != nil {
                return nil, err
        }
        out := make([]checkpoint.ParagraphData, 0, len(paragraphs))
        for _, p := range paragraphs {
                out = append(out, checkpoint.ParagraphData{
                        ID:        p.ID,
                        Content:   p.Content,
                        Type:      p.Type,
                        Order:     p.Order,
                        WordCount: p.WordCount,
                })
        }
        return out, nil
}

func (a *paragraphSnapshotterAdapter) ReplaceAllParagraphs(ctx context.Context, chapterID string, paras []checkpoint.ParagraphData) error {
        db := database.GetDB()
        return db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
                if err := tx.Unscoped().
                        Where("chapter_id = ?", chapterID).
                        Delete(&paragraph.Paragraph{}).Error; err != nil {
                        return err
                }
                for _, p := range paras {
                        sanitisedContent := utils.SanitizeHTML(p.Content)
                        var wc int
                        if p.Type == paragraph.TypeImage {
                                wc = 0
                        } else {
                                wc = utils.CountWords(sanitisedContent)
                        }
                        newP := &paragraph.Paragraph{
                                ID:        p.ID,
                                ChapterID: chapterID,
                                Content:   sanitisedContent,
                                Type:      p.Type,
                                Order:     p.Order,
                                WordCount: wc,
                        }
                        if err := tx.Create(newP).Error; err != nil {
                                return err
                        }
                }
                return nil
        })
}

// statisticsFetcherAdapter wraps bookstatistics.Repository to satisfy
// book.StatisticsFetcher. GetByBookID uses GetOrCreate so a missing
// statistics row (book just created, no engagement yet) returns a zero-
// value row instead of ErrNotFound — callers merge without a nil check.
type statisticsFetcherAdapter struct {
        stats bookstatistics.Repository
}

func (a *statisticsFetcherAdapter) GetByBookID(ctx context.Context, bookID string) (*bookstatistics.BookStatistics, error) {
        return a.stats.GetOrCreate(ctx, bookID)
}

func (a *statisticsFetcherAdapter) GetByBookIDs(ctx context.Context, bookIDs []string) (map[string]*bookstatistics.BookStatistics, error) {
        return a.stats.GetByBookIDs(ctx, bookIDs)
}

// chapterStatisticsFetcherAdapter wraps chapterstatistics.Repository to
// satisfy chapter.StatisticsFetcher. GetByChapterID uses GetOrCreate so a
// missing statistics row (chapter with no engagement yet) returns a zero-value row instead of ErrNotFound.
type chapterStatisticsFetcherAdapter struct {
        stats chapterstatistics.Repository
}

func (a *chapterStatisticsFetcherAdapter) GetByChapterID(ctx context.Context, chapterID string) (*chapterstatistics.ChapterStatistics, error) {
        return a.stats.GetOrCreate(ctx, chapterID)
}

func (a *chapterStatisticsFetcherAdapter) GetByChapterIDs(ctx context.Context, chapterIDs []string) (map[string]*chapterstatistics.ChapterStatistics, error) {
        return a.stats.GetByChapterIDs(ctx, chapterIDs)
}

// commentUserResolverAdapter wraps user.Repository to satisfy the
// UserResolver interface declared by each comment service
// (bookcomment.UserResolver, chaptercomment.UserResolver,
// paragraphcomment.UserResolver).
type commentUserResolverAdapter struct {
        users user.Repository
}

// GetByID returns the lightweight user summary for userID. When the user
// does not exist (soft-deleted or unknown), returns a zero-value summary
// keyed by userID with empty username + display_name + avatar_url — the
// caller treats an empty display_name as "Unknown user".
func (a *commentUserResolverAdapter) GetByID(ctx context.Context, userID string) (dto.UserSummary, error) {
        if userID == "" {
                return dto.UserSummary{}, nil
        }
        u, err := a.users.FindByID(ctx, userID)
        if err != nil {
                return dto.UserSummary{}, err
        }
        return dto.UserSummary{
                ID:          u.ID,
                Username:    u.Username,
                DisplayName: u.DisplayName,
                AvatarURL:   u.AvatarURL,
        }, nil
}

// followerListPrivacyCheckerAdapter wraps userprivacy.Repository to
// satisfy userfollower.ListPrivacyChecker. It reports whether the owner's
// follower / following lists are private (hidden from non-owner viewers).
type followerListPrivacyCheckerAdapter struct {
        privacy userprivacy.Repository
}

func (a *followerListPrivacyCheckerAdapter) IsFollowersListPrivate(ctx context.Context, ownerID string) (bool, error) {
        p, err := a.privacy.GetOrCreate(ctx, ownerID)
        if err != nil {
                return false, err
        }
        return p.FollowersListPrivate, nil
}

func (a *followerListPrivacyCheckerAdapter) IsFollowingListPrivate(ctx context.Context, ownerID string) (bool, error) {
        p, err := a.privacy.GetOrCreate(ctx, ownerID)
        if err != nil {
                return false, err
        }
        return p.FollowingListPrivate, nil
}

// Compile-time guard: the adapter satisfies userfollower.ListPrivacyChecker.
var _ follower.ListPrivacyChecker = (*followerListPrivacyCheckerAdapter)(nil)

// bookmarkBookFetcherAdapter wraps book.Service to satisfy bookmark.BookFetcher.
type bookmarkBookFetcherAdapter struct {
        books *book.Service
}

func (a *bookmarkBookFetcherAdapter) FetchBook(ctx context.Context, bookID string) (dto.BookResponse, error) {
        return a.books.FetchByID(ctx, bookID)
}

// Compile-time guard: the adapter satisfies bookmark.BookFetcher.
var _ bookmark.BookFetcher = (*bookmarkBookFetcherAdapter)(nil)

// Compile-time guards: the adapter satisfies the UserResolver interface
// declared by every comment service.
var (
        _ bookcomment.UserResolver      = (*commentUserResolverAdapter)(nil)
        _ chaptercomment.UserResolver   = (*commentUserResolverAdapter)(nil)
        _ paragraphcomment.UserResolver = (*commentUserResolverAdapter)(nil)
)
