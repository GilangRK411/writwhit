// Package book — service.go is the business-logic layer for the Book
// aggregate. It owns authorisation (only the author can mutate their own
// books; public books are readable by anyone) and orchestrates the
// repository.
//
// AuthorName on BookResponse is populated via an optional AuthorResolver
// collaborator. The wiring layer supplies a concrete implementation
// (typically wrapping the user.Repository); when nil, AuthorName is left
// blank. This keeps the book package free of a cross-domain import.
package book

import (
        "context"
        "errors"
        "io"
        "net/http"
        "strings"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/modules/bookstatistics"
        "github.com/writwhit/backend/main/controller/category"
        "github.com/writwhit/backend/main/controller/tag"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/storage"
        "github.com/writwhit/backend/main/utils"
)

// AuthorResolver resolves a user ID to a display name + username + avatar
// URL. The wiring layer supplies a concrete implementation; when nil,
// BookResponse.AuthorName + AuthorUsername + AuthorPicture are left empty.
type AuthorResolver interface {
        AuthorName(ctx context.Context, userID string) (string, error)
        AuthorUsername(ctx context.Context, userID string) (string, error)
        AuthorPicture(ctx context.Context, userID string) (string, error)
}

// CategoryResolver resolves a slice of category slugs to category IDs.
// Implemented by category.Service.ResolveBySlugs.
type CategoryResolver interface {
        ResolveBySlugs(ctx context.Context, slugs []string) ([]string, error)
        IncrementUseCount(ctx context.Context, id string, delta int) error
}

// TagResolver resolves a slice of tag names to tag IDs (upserting as needed)
// and maintains use_count. Implemented by tag.Service.
type TagResolver interface {
        ResolveByNames(ctx context.Context, names []string) ([]string, error)
        IncrementUseCount(ctx context.Context, id string, delta int) error
}

// ViewerPolicy reports whether a viewer may be shown adult-mode books. The
// wiring layer supplies a concrete implementation (wrapping user.Repository
// + user.IsAdult); when nil, adult books are hidden from every listing.
// The author always sees their own books regardless.
type ViewerPolicy interface {
        CanViewAdult(ctx context.Context, userID string) (bool, error)
}

// StatisticsFetcher reads the denormalised engagement counters for a book
// (or a batch of books) from the book_statistics table.
type StatisticsFetcher interface {
        GetByBookID(ctx context.Context, bookID string) (*bookstatistics.BookStatistics, error)
        GetByBookIDs(ctx context.Context, bookIDs []string) (map[string]*bookstatistics.BookStatistics, error)
}

// Service is the book-domain business-logic layer.
type Service struct {
        repo    Repository
        authors AuthorResolver
        cats    CategoryResolver
        tags    TagResolver
        storage *storage.Client
        stats   StatisticsFetcher
        logger  *zap.Logger

        // viewers resolves the 18+ eligibility of a listing viewer. Injected
        // by the wiring layer via SetViewerPolicy.
        viewers ViewerPolicy

        // likeSvc is held so Delete can cascade-cleanup likes on the deleted
        // book. Injected by the wiring layer via SetLikeService.
        likeSvc BookLikeCleaner

        // ratingSvc is held so Delete can cascade-cleanup ratings on the deleted
        // book. Injected by the wiring layer via SetRatingService.
        ratingSvc RatingCleaner
}

// BookLikeCleaner is the minimal interface book.Service needs from
// booklike.Service for cascade cleanup on book deletion.
type BookLikeCleaner interface {
        DeleteAllForBook(ctx context.Context, bookID string) error
}

// RatingCleaner is the minimal interface book.Service needs from rating.Service
// for cascade cleanup on book deletion. Declared locally to avoid a
// book → rating import cycle.
type RatingCleaner interface {
        DeleteAllForBook(ctx context.Context, bookID string) error
}

// SetLikeService wires the book like service for cascade cleanup on book deletion.
func (s *Service) SetLikeService(lc BookLikeCleaner) *Service {
        s.likeSvc = lc
        return s
}

// SetRatingService wires the rating service for cascade cleanup on book deletion.
func (s *Service) SetRatingService(rc RatingCleaner) *Service {
        s.ratingSvc = rc
        return s
}

// NewService wires the service with its repository + logger. authors may
// be nil (AuthorName + AuthorUsername left blank in responses).
func NewService(repo Repository, authors AuthorResolver, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, authors: authors, logger: log}
}

// SetStorage wires the Cloudinary client for cover uploads.
func (s *Service) SetStorage(c *storage.Client) *Service {
        s.storage = c
        return s
}

// SetCategoryResolver wires the category resolver (slug → ID + use_count).
func (s *Service) SetCategoryResolver(c CategoryResolver) *Service {
        s.cats = c
        return s
}

// SetTagResolver wires the tag resolver (name → ID via upsert + use_count).
func (s *Service) SetTagResolver(t TagResolver) *Service {
        s.tags = t
        return s
}

// SetViewerPolicy wires the 18+ eligibility resolver used by the adult_mode
// listing gate. When nil, adult books are hidden from every listing.
func (s *Service) SetViewerPolicy(v ViewerPolicy) *Service {
        s.viewers = v
        return s
}

// SetStatisticsFetcher wires the book_statistics reader used to populate
// the engagement counters on BookResponse. When nil, counts default to
// zero (useful for tests + for freshly-created books).
func (s *Service) SetStatisticsFetcher(f StatisticsFetcher) *Service {
        s.stats = f
        return s
}

// viewerMaySeeAdult reports whether the viewer may be shown adult-mode
// books in listings. Anonymous viewers, missing policy, policy errors and
// under-age viewers all resolve to false, so the frontend never has to filter manually.
func (s *Service) viewerMaySeeAdult(ctx context.Context, viewerID string) bool {
        if viewerID == "" || s.viewers == nil {
                return false
        }
        ok, err := s.viewers.CanViewAdult(ctx, viewerID)
        if err != nil {
                s.logger.Warn("book.list: adult eligibility check failed; hiding adult books",
                        zap.String("viewer_id", viewerID), zap.Error(err))
                return false
        }
        return ok
}

// UploadCover uploads a cover image for the given book to Cloudinary and
// updates the book's CoverURL. Only the book's author may upload a cover.
// The old cover (if any) is overwritten in Cloudinary (deterministic public ID).
func (s *Service) UploadCover(ctx context.Context, authorID, bookID string, reader io.Reader) (dto.BookResponse, error) {
        if s.storage == nil || !s.storage.Enabled() {
                return dto.BookResponse{}, utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        b, err := s.repo.FindByID(ctx, bookID)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if b.AuthorID != authorID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        url, err := s.storage.Upload(ctx, reader, storage.CoverPublicID(bookID))
        if err != nil {
                return dto.BookResponse{}, utils.Wrap(err, http.StatusInternalServerError, "cover upload failed")
        }
        b.CoverURL = url
        if err := s.repo.Update(ctx, b); err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, b), nil
}

// DeleteCover removes the book's cover from Cloudinary and clears CoverURL.
// Only the book's author may delete the cover.
func (s *Service) DeleteCover(ctx context.Context, authorID, bookID string) error {
        if s.storage == nil || !s.storage.Enabled() {
                return utils.New(http.StatusServiceUnavailable, "media storage not configured")
        }
        b, err := s.repo.FindByID(ctx, bookID)
        if err != nil {
                return err
        }
        if b.AuthorID != authorID {
                return utils.ErrNotFound
        }
        if b.CoverURL == "" {
                return nil
        }
        if err := s.storage.Delete(ctx, storage.CoverPublicID(bookID)); err != nil {
                s.logger.Warn("delete cover from cloudinary failed", zap.Error(err))
        }
        b.CoverURL = ""
        return s.repo.Update(ctx, b)
}

// Create inserts a new book owned by authorID. CategorySlugs are resolved to
// predefined categories; Tags are resolved (upserted) by name. use_count on
// each category/tag is incremented.
func (s *Service) Create(ctx context.Context, authorID string, req dto.CreateBookRequest) (dto.BookResponse, error) {
        if authorID == "" {
                return dto.BookResponse{}, utils.ErrUnauthorized
        }
        title := strings.TrimSpace(req.Title)
        if title == "" {
                return dto.BookResponse{}, utils.New(http.StatusBadRequest, "title is required")
        }
        dup, err := s.repo.ExistsByTitle(ctx, authorID, title, "")
        if err != nil {
                return dto.BookResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate title check")
        }
        if dup {
                return dto.BookResponse{}, utils.New(http.StatusConflict, "Book with this title already exists")
        }
        lang, ok := utils.NormalizeLanguage(req.Language)
        if !ok {
                return dto.BookResponse{}, utils.New(http.StatusBadRequest,
                        "unsupported language: "+req.Language+"; must be one of: en, es, zh, hi, ar, pt, id, fr, ja, ko (or the full language name)")
        }
        audience, ok := utils.NormalizeTargetAudience(req.TargetAudience)
        if !ok {
                return dto.BookResponse{}, utils.New(http.StatusBadRequest,
                        "invalid target_audience: "+req.TargetAudience+"; must be one of: kids, teen, adult")
        }
        if audience == "" {
                audience = utils.TargetAudienceAdult
        }
        adultMode := req.AdultMode
        utils.EnforceAudienceAdultModeConsistency(&audience, &adultMode)

        b := &Book{
                Title:          title,
                Description:    req.Description,
                CoverURL:       req.CoverURL,
                Language:       lang,
                TargetAudience: audience,
                AuthorID:       authorID,
                IsPublic:       req.IsPublic,
                AdultMode:      adultMode,
                Status:         "draft",
        }
        if err := s.repo.Create(ctx, b); err != nil {
                return dto.BookResponse{}, err
        }
        if len(req.CategorySlugs) > 0 && s.cats != nil {
                catIDs, err := s.cats.ResolveBySlugs(ctx, req.CategorySlugs)
                if err != nil {
                        return dto.BookResponse{}, err
                }
                if err := s.repo.ReplaceCategories(ctx, b.ID, catIDs); err != nil {
                        return dto.BookResponse{}, err
                }
                for _, id := range catIDs {
                        _ = s.cats.IncrementUseCount(ctx, id, 1)
                }
        }
        if len(req.Tags) > 0 && s.tags != nil {
                tagIDs, err := s.tags.ResolveByNames(ctx, req.Tags)
                if err != nil {
                        return dto.BookResponse{}, err
                }
                if err := s.repo.ReplaceTags(ctx, b.ID, tagIDs); err != nil {
                        return dto.BookResponse{}, err
                }
                for _, id := range tagIDs {
                        _ = s.tags.IncrementUseCount(ctx, id, 1)
                }
        }
        loaded, err := s.repo.FindByID(ctx, b.ID)
        if err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, loaded), nil
}

// GetByID loads a book by id. Access control: public books are readable
// by anyone; private books require requesterID == AuthorID. Anonymous
// requests (requesterID="") can read public books only.
func (s *Service) GetByID(ctx context.Context, requesterID, id string) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if !b.IsPublic && b.AuthorID != requesterID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        return s.toDTO(ctx, b), nil
}

// FetchByID loads a book by id and returns the fully-enriched BookResponse
// (author name + username + picture + engagement stats).
func (s *Service) FetchByID(ctx context.Context, bookID string) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, bookID)
        if err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, b), nil
}

// ListPublic returns a page of public books visible to viewerID ("" =
// anonymous). Adult-mode books are only included when the viewer is a verified adult (18+)
func (s *Service) ListPublic(ctx context.Context, viewerID string, page, pageSize int, opts ...ListOption) ([]dto.BookResponse, int64, error) {
        filter := applyListOptions(opts)
        includeAdult := s.viewerMaySeeAdult(ctx, viewerID)
        books, total, err := s.repo.List(ctx, true, filter.authorID, includeAdult, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := s.toDTOBatch(ctx, books)
        return out, total, nil
}

// ListByAuthor returns books authored by authorID, as visible to
// requesterID ("" = anonymous). When requesterID == authorID, private and
// adult-mode books are included (the author always sees their own books);
// otherwise only public books are returned and adult-mode books are hidden
// unless the requester is a verified adult (18+).
func (s *Service) ListByAuthor(ctx context.Context, authorID, requesterID string, page, pageSize int) ([]dto.BookResponse, int64, error) {
        if authorID == "" {
                return nil, 0, utils.ErrBadRequest
        }
        includePrivate := authorID == requesterID
        includeAdult := includePrivate || s.viewerMaySeeAdult(ctx, requesterID)
        books, total, err := s.repo.List(ctx, !includePrivate, authorID, includeAdult, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := s.toDTOBatch(ctx, books)
        return out, total, nil
}

// Update applies a partial update to a book owned by authorID. Authorship
// is enforced — non-authors receive ErrForbidden (or ErrNotFound to avoid
// leaking existence). When CategorySlugs or Tags are provided, the
// associations are replaced and use_count is maintained via diff (increment
// newly-associated, decrement removed).
func (s *Service) Update(ctx context.Context, authorID, id string, req dto.UpdateBookRequest) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if b.AuthorID != authorID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        if req.Title != nil {
                newTitle := strings.TrimSpace(*req.Title)
                if newTitle == "" {
                        return dto.BookResponse{}, utils.New(http.StatusBadRequest, "title cannot be empty")
                }
                if newTitle != b.Title {
                        dup, err := s.repo.ExistsByTitle(ctx, b.AuthorID, newTitle, b.ID)
                        if err != nil {
                                return dto.BookResponse{}, utils.Wrap(err, http.StatusInternalServerError, "duplicate title check")
                        }
                        if dup {
                                return dto.BookResponse{}, utils.New(http.StatusConflict, "you already have a book with this title")
                        }
                }
                b.Title = newTitle
        }
        if req.Description != nil {
                b.Description = *req.Description
        }
        if req.CoverURL != nil {
                b.CoverURL = *req.CoverURL
        }
        if req.CategorySlugs != nil && s.cats != nil {
                oldIDs := categoryIDs(b.Categories)
                newIDs, err := s.cats.ResolveBySlugs(ctx, req.CategorySlugs)
                if err != nil {
                        return dto.BookResponse{}, err
                }
                if err := s.repo.ReplaceCategories(ctx, b.ID, newIDs); err != nil {
                        return dto.BookResponse{}, err
                }
                s.diffUseCount(ctx, s.cats.IncrementUseCount, oldIDs, newIDs)
        }
        if req.Tags != nil && s.tags != nil {
                oldIDs := tagIDs(b.Tags)
                newIDs, err := s.tags.ResolveByNames(ctx, req.Tags)
                if err != nil {
                        return dto.BookResponse{}, err
                }
                if err := s.repo.ReplaceTags(ctx, b.ID, newIDs); err != nil {
                        return dto.BookResponse{}, err
                }
                s.diffUseCount(ctx, s.tags.IncrementUseCount, oldIDs, newIDs)
        }
        if req.IsPublic != nil {
                b.IsPublic = *req.IsPublic
        }
        if req.Language != nil {
                lang, ok := utils.NormalizeLanguage(*req.Language)
                if !ok {
                        return dto.BookResponse{}, utils.New(http.StatusBadRequest,
                                "unsupported language: "+*req.Language+"; must be one of: en, es, zh, hi, ar, pt, id, fr, ja, ko (or the full language name)")
                }
                b.Language = lang
        }
        var newAudience string
        if req.TargetAudience != nil {
                aud, ok := utils.NormalizeTargetAudience(*req.TargetAudience)
                if !ok {
                        return dto.BookResponse{}, utils.New(http.StatusBadRequest,
                                "invalid target_audience: "+*req.TargetAudience+"; must be one of: kids, teen, adult")
                }
                if aud == "" {
                        aud = utils.TargetAudienceAdult
                }
                newAudience = aud
                b.TargetAudience = aud
        }
        if req.AdultMode != nil {
                b.AdultMode = *req.AdultMode
        }
        audiencePtr := &b.TargetAudience
        adultPtr := &b.AdultMode
        utils.EnforceAudienceAdultModeConsistency(audiencePtr, adultPtr)
        _ = newAudience
        if err := s.repo.Update(ctx, b); err != nil {
                return dto.BookResponse{}, err
        }
        loaded, err := s.repo.FindByID(ctx, b.ID)
        if err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, loaded), nil
}

// diffUseCount increments use_count for IDs in newIDs that aren't in oldIDs
// (added) and decrements for IDs in oldIDs that aren't in newIDs (removed).
// incr is a closure that calls the resolver's IncrementUseCount.
func (s *Service) diffUseCount(ctx context.Context, incr func(context.Context, string, int) error, oldIDs, newIDs []string) {
        oldSet := make(map[string]struct{}, len(oldIDs))
        for _, id := range oldIDs {
                oldSet[id] = struct{}{}
        }
        newSet := make(map[string]struct{}, len(newIDs))
        for _, id := range newIDs {
                newSet[id] = struct{}{}
        }
        for id := range newSet {
                if _, ok := oldSet[id]; !ok {
                        _ = incr(ctx, id, 1)
                }
        }
        for id := range oldSet {
                if _, ok := newSet[id]; !ok {
                        _ = incr(ctx, id, -1)
                }
        }
}

// categoryIDs / tagIDs extract the ID slices from the preloaded associations.
func categoryIDs(cats []category.Category) []string {
        out := make([]string, 0, len(cats))
        for i := range cats {
                out = append(out, cats[i].ID)
        }
        return out
}
func tagIDs(tags []tag.Tag) []string {
        out := make([]string, 0, len(tags))
        for i := range tags {
                out = append(out, tags[i].ID)
        }
        return out
}

// Delete soft-deletes a book owned by authorID. Authorship is enforced. The
// use_count on each associated category/tag is decremented (best-effort).
// Likes on the book are also deleted (cascade cleanup).
func (s *Service) Delete(ctx context.Context, authorID, id string) error {
        b, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return err
        }
        if b.AuthorID != authorID {
                return utils.ErrNotFound
        }
        // Decrement use_count for each associated category (best-effort).
        if s.cats != nil {
                for _, c := range b.Categories {
                        _ = s.cats.IncrementUseCount(ctx, c.ID, -1)
                }
        }
        if s.tags != nil {
                for _, t := range b.Tags {
                        _ = s.tags.IncrementUseCount(ctx, t.ID, -1)
                }
        }
        // Cascade-delete likes on this book (best-effort).
        if s.likeSvc != nil {
                if err := s.likeSvc.DeleteAllForBook(ctx, id); err != nil {
                        s.logger.Warn("book.Delete: delete likes failed", zap.String("id", id), zap.Error(err))
                }
        }
        // Cascade-delete ratings on this book (best-effort).
        if s.ratingSvc != nil {
                if err := s.ratingSvc.DeleteAllForBook(ctx, id); err != nil {
                        s.logger.Warn("book.Delete: delete ratings failed", zap.String("id", id), zap.Error(err))
                }
        }
        return s.repo.Delete(ctx, id)
}

// ToggleCompleted flips the is_completed flag on a book owned by authorID.
// Returns the updated book as a BookResponse.
func (s *Service) ToggleCompleted(ctx context.Context, authorID, id string) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if b.AuthorID != authorID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        newVal := !b.IsCompleted
        if err := s.repo.SetCompleted(ctx, id, newVal); err != nil {
                return dto.BookResponse{}, err
        }
        // Reload to return a full response with preloaded associations.
        loaded, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, loaded), nil
}

// SetAdultMode sets the adult_mode flag on a book owned by authorID to an
// explicit On/Off value. Only the author may change it; non-owners receive
// ErrNotFound (existence is not leaked). Returns the updated book.
func (s *Service) SetAdultMode(ctx context.Context, authorID, id string, enabled bool) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if b.AuthorID != authorID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        if err := s.repo.SetAdultMode(ctx, id, enabled); err != nil {
                return dto.BookResponse{}, err
        }
        if enabled && b.TargetAudience != utils.TargetAudienceAdult {
                if err := s.repo.SetTargetAudience(ctx, id, utils.TargetAudienceAdult); err != nil {
                        s.logger.Warn("SetAdultMode: failed to force target_audience=adult",
                                zap.String("book_id", id), zap.Error(err))
                }
        }
        loaded, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, loaded), nil
}

// ToggleAdultMode flips the adult_mode flag (false↔true) on a book owned
// by authorID — the On/Off trigger mirroring ToggleCompleted. Returns the
// updated book.
func (s *Service) ToggleAdultMode(ctx context.Context, authorID, id string) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if b.AuthorID != authorID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        return s.SetAdultMode(ctx, authorID, id, !b.AdultMode)
}

// RemoveTag removes a single tag (identified by slug) from a book owned by
// authorID. Decrements the tag's use_count. Returns the updated book.
func (s *Service) RemoveTag(ctx context.Context, authorID, bookID, tagSlug string) (dto.BookResponse, error) {
        b, err := s.repo.FindByID(ctx, bookID)
        if err != nil {
                return dto.BookResponse{}, err
        }
        if b.AuthorID != authorID {
                return dto.BookResponse{}, utils.ErrNotFound
        }
        // Find the tag to get its ID for use_count decrement.
        for _, t := range b.Tags {
                if t.Slug == tagSlug {
                        if err := s.repo.RemoveTag(ctx, bookID, tagSlug); err != nil {
                                return dto.BookResponse{}, err
                        }
                        // Decrement use_count (best-effort).
                        if s.tags != nil {
                                _ = s.tags.IncrementUseCount(ctx, t.ID, -1)
                        }
                        break
                }
        }
        // Reload to return updated associations.
        loaded, err := s.repo.FindByID(ctx, bookID)
        if err != nil {
                return dto.BookResponse{}, err
        }
        return s.toDTO(ctx, loaded), nil
}

// ListByCategory returns public books linked to the given category slug, as visible to viewerID. 
func (s *Service) ListByCategory(ctx context.Context, viewerID, categorySlug string, page, pageSize int) ([]dto.BookResponse, int64, error) {
        books, total, err := s.repo.ListByCategory(ctx, categorySlug, s.viewerMaySeeAdult(ctx, viewerID), page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := s.toDTOBatch(ctx, books)
        return out, total, nil
}

// ListByTag returns public books linked to the given tag slug, as visible to viewerID. 
func (s *Service) ListByTag(ctx context.Context, viewerID, tagSlug string, page, pageSize int) ([]dto.BookResponse, int64, error) {
        books, total, err := s.repo.ListByTag(ctx, tagSlug, s.viewerMaySeeAdult(ctx, viewerID), page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := s.toDTOBatch(ctx, books)
        return out, total, nil
}

// Search returns public books whose title or description matches query, as visible to viewerID.
func (s *Service) Search(ctx context.Context, viewerID, query string, page, pageSize int) ([]dto.BookResponse, int64, error) {
        query = strings.TrimSpace(query)
        if query == "" {
                return s.ListPublic(ctx, viewerID, page, pageSize)
        }
        books, total, err := s.repo.Search(ctx, query, true, s.viewerMaySeeAdult(ctx, viewerID), page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := s.toDTOBatch(ctx, books)
        return out, total, nil
}

// toDTO converts a Book model to a BookResponse, populating AuthorName +
// AuthorUsername via the AuthorResolver (when wired) and the engagement
func (s *Service) toDTO(ctx context.Context, b *Book) dto.BookResponse {
        resp := b.ToDTO()
        if s.authors != nil && b.AuthorID != "" {
                if name, err := s.authors.AuthorName(ctx, b.AuthorID); err == nil {
                        resp.AuthorName = name
                } else if !errors.Is(err, utils.ErrNotFound) {
                        s.logger.Warn("book.toDTO: author name lookup failed", zap.Error(err))
                }
                if uname, err := s.authors.AuthorUsername(ctx, b.AuthorID); err == nil {
                        resp.AuthorUsername = uname
                } else if !errors.Is(err, utils.ErrNotFound) {
                        s.logger.Warn("book.toDTO: author username lookup failed", zap.Error(err))
                }
                if pic, err := s.authors.AuthorPicture(ctx, b.AuthorID); err == nil {
                        resp.AuthorPicture = pic
                } else if !errors.Is(err, utils.ErrNotFound) {
                        s.logger.Warn("book.toDTO: author picture lookup failed", zap.Error(err))
                }
        }
        if s.stats != nil {
                if st, err := s.stats.GetByBookID(ctx, b.ID); err == nil && st != nil {
                        mergeStats(&resp, st)
                } else if err != nil {
                        s.logger.Warn("book.toDTO: statistics fetch failed",
                                zap.String("book_id", b.ID), zap.Error(err))
                }
        }
        return resp
}

// toDTOBatch converts a slice of Book models to BookResponses, populating
// AuthorName + AuthorUsername + engagement counters via batched lookups to
// avoid N+1. AuthorName / AuthorUsername resolution remains per-book (the
func (s *Service) toDTOBatch(ctx context.Context, books []Book) []dto.BookResponse {
        out := make([]dto.BookResponse, 0, len(books))
        if len(books) == 0 {
                return out
        }
        var statsMap map[string]*bookstatistics.BookStatistics
        if s.stats != nil {
                ids := make([]string, 0, len(books))
                for i := range books {
                        ids = append(ids, books[i].ID)
                }
                if m, err := s.stats.GetByBookIDs(ctx, ids); err == nil {
                        statsMap = m
                } else {
                        s.logger.Warn("book.toDTOBatch: statistics batch fetch failed",
                                zap.Error(err))
                }
        }
        for i := range books {
                resp := books[i].ToDTO()
                if s.authors != nil && books[i].AuthorID != "" {
                        if name, err := s.authors.AuthorName(ctx, books[i].AuthorID); err == nil {
                                resp.AuthorName = name
                        } else if !errors.Is(err, utils.ErrNotFound) {
                                s.logger.Warn("book.toDTOBatch: author name lookup failed",
                                        zap.String("book_id", books[i].ID), zap.Error(err))
                        }
                        if uname, err := s.authors.AuthorUsername(ctx, books[i].AuthorID); err == nil {
                                resp.AuthorUsername = uname
                        } else if !errors.Is(err, utils.ErrNotFound) {
                                s.logger.Warn("book.toDTOBatch: author username lookup failed",
                                        zap.String("book_id", books[i].ID), zap.Error(err))
                        }
                        if pic, err := s.authors.AuthorPicture(ctx, books[i].AuthorID); err == nil {
                                resp.AuthorPicture = pic
                        } else if !errors.Is(err, utils.ErrNotFound) {
                                s.logger.Warn("book.toDTOBatch: author picture lookup failed",
                                        zap.String("book_id", books[i].ID), zap.Error(err))
                        }
                }
                if statsMap != nil {
                        if st, ok := statsMap[books[i].ID]; ok && st != nil {
                                mergeStats(&resp, st)
                        }
                }
                out = append(out, resp)
        }
        return out
}

// mergeStats applies the engagement counters from a BookStatistics row to a BookResponse.
func mergeStats(resp *dto.BookResponse, st *bookstatistics.BookStatistics) {
        if resp == nil || st == nil {
                return
        }
        resp.ChapterCount = int(st.ChapterCount)
        resp.WordCount = int(st.WordCount)
        resp.LikeCount = int(st.LikeCount)
        resp.RatingCount = int(st.RatingCount)
        resp.RatingAvg = st.RatingAvg()
        resp.CommentCount = int(st.CommentCount)
}

// --- ListOption ---

// ListOption configures ListPublic filtering. Currently only the
// WithAuthorID option is supported; future options (tag, language) can be
// added following the same pattern.
type ListOption func(*listFilter)

type listFilter struct {
        authorID string
}

// applyListOptions folds the variadic options into a single filter value.
func applyListOptions(opts []ListOption) listFilter {
        f := listFilter{}
        for _, o := range opts {
                o(&f)
        }
        return f
}

// WithAuthorID restricts ListPublic results to books authored by userID.
func WithAuthorID(userID string) ListOption {
        return func(f *listFilter) { f.authorID = userID }
}