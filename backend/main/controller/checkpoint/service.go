// Package checkpoint — service.go is the business-logic layer for the
// ChapterCheckpoint aggregate. It provides version-history capabilities
// (create, list, view, restore, delete) for chapter content.
//
// To avoid cross-imports between controller packages, the service declares
// slim collaborator interfaces (ChapterAuthorizer, ChapterSnapshotter,
// ParagraphSnapshotter, WordCountRecomputer) that the wiring layer
// (router) implements via adapter structs.
package checkpoint

import (
        "context"
        "encoding/json"
        "errors"
        "net/http"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// ---------- Collaborator interfaces ----------

// ChapterAuthorizer resolves a chapter ID to its book's author ID.
// Implemented by the wiring layer (see chapterAuthorResolverAdapter in router).
type ChapterAuthorizer interface {
        ChapterAuthorID(ctx context.Context, chapterID string) (string, error)
}

// ChapterSnapshotter loads and updates chapter metadata for snapshots.
type ChapterSnapshotter interface {
        LoadChapter(ctx context.Context, chapterID string) (ChapterData, error)
        UpdateChapter(ctx context.Context, chapterID string, data ChapterData) error
}

// ParagraphSnapshotter loads and replaces all paragraphs in a chapter.
type ParagraphSnapshotter interface {
        LoadAllParagraphs(ctx context.Context, chapterID string) ([]ParagraphData, error)
        ReplaceAllParagraphs(ctx context.Context, chapterID string, paragraphs []ParagraphData) error
}

// WordCountRecomputer recomputes the denormalised word_count on
// chapter_statistics AND book_statistics after a checkpoint restore (which replaces all paragraphs).
type WordCountRecomputer interface {
        RecomputeForChapter(ctx context.Context, chapterID string) error
}

// ---------- Data types ----------

// ChapterData holds the chapter fields needed for a checkpoint snapshot.
type ChapterData struct {
        Title   string
        Summary string
        ArcID   *string
}

// ParagraphData holds a single paragraph's fields for a checkpoint snapshot.
type ParagraphData struct {
        ID        string
        Content   string
        Type      string
        Order     int
        WordCount int
}

// ---------- Service ----------

// Service is the checkpoint-domain business-logic layer.
type Service struct {
        repo        Repository
        chapters    ChapterSnapshotter
        paragraphs  ParagraphSnapshotter
        authorizer  ChapterAuthorizer
        wordCounter WordCountRecomputer
        logger      *zap.Logger
}

// NewService wires the service with its collaborators.
func NewService(
        repo Repository,
        chapters ChapterSnapshotter,
        paragraphs ParagraphSnapshotter,
        authorizer ChapterAuthorizer,
        log *zap.Logger,
) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{
                repo:       repo,
                chapters:   chapters,
                paragraphs: paragraphs,
                authorizer: authorizer,
                logger:     log,
        }
}

// SetWordCountUpdater wires the optional word-count recomputer.
func (s *Service) SetWordCountUpdater(u WordCountRecomputer) *Service {
        s.wordCounter = u
        return s
}

// Create snapshots the current chapter + paragraphs from the DB and stores
// them as a checkpoint. Only the chapter's author may create checkpoints.
func (s *Service) Create(ctx context.Context, authorID, chapterID string, label string) (dto.CheckpointResponse, error) {
        if authorID == "" {
                return dto.CheckpointResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, chapterID, authorID); err != nil {
                return dto.CheckpointResponse{}, err
        }
        label = validLabel(label)

        chData, err := s.chapters.LoadChapter(ctx, chapterID)
        if err != nil {
                return dto.CheckpointResponse{}, err
        }

        paras, err := s.paragraphs.LoadAllParagraphs(ctx, chapterID)
        if err != nil {
                return dto.CheckpointResponse{}, err
        }

        items := make([]dto.ParagraphSnapshotItem, 0, len(paras))
        totalWords := 0
        for _, p := range paras {
                items = append(items, dto.ParagraphSnapshotItem{
                        ID:        p.ID,
                        Content:   p.Content,
                        Type:      p.Type,
                        Order:     p.Order,
                        WordCount: p.WordCount,
                })
                totalWords += p.WordCount
        }

        snapshotJSON, err := json.Marshal(items)
        if err != nil {
                return dto.CheckpointResponse{}, utils.Wrap(err, http.StatusInternalServerError, "failed to serialize paragraph snapshot")
        }

        cp := &ChapterCheckpoint{
                ChapterID:          chapterID,
                Label:              label,
                Title:              chData.Title,
                Summary:            chData.Summary,
                ArcID:              chData.ArcID,
                ParagraphsSnapshot: string(snapshotJSON),
                WordCount:          totalWords,
                ParagraphCount:     len(paras),
        }

        if err := s.repo.Create(ctx, cp); err != nil {
                return dto.CheckpointResponse{}, err
        }

        return cp.ToResponse()
}

// GetByID loads a single checkpoint by ID. Only the chapter's author may view.
func (s *Service) GetByID(ctx context.Context, authorID, id string) (dto.CheckpointResponse, error) {
        if authorID == "" {
                return dto.CheckpointResponse{}, utils.ErrUnauthorized
        }
        cp, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return dto.CheckpointResponse{}, err
        }
        if err := s.checkAuthor(ctx, cp.ChapterID, authorID); err != nil {
                return dto.CheckpointResponse{}, err
        }
        return cp.ToResponse()
}

// GetLatest returns the most recent checkpoint for a chapter.
func (s *Service) GetLatest(ctx context.Context, authorID, chapterID string) (dto.CheckpointResponse, error) {
        if authorID == "" {
                return dto.CheckpointResponse{}, utils.ErrUnauthorized
        }
        if err := s.checkAuthor(ctx, chapterID, authorID); err != nil {
                return dto.CheckpointResponse{}, err
        }
        cp, err := s.repo.FindLatestByChapterID(ctx, chapterID)
        if err != nil {
                return dto.CheckpointResponse{}, err
        }
        return cp.ToResponse()
}

// List returns all checkpoints for a chapter (newest first), paginated. When
// label is non-empty, results are filtered by the label column. The response
// uses the summary DTO (no paragraphs payload) to keep lists lightweight.
func (s *Service) List(ctx context.Context, authorID, chapterID, label string, page, pageSize int) ([]dto.CheckpointSummary, int64, error) {
        if authorID == "" {
                return nil, 0, utils.ErrUnauthorized
        }
        if label != "" && !isValidLabel(label) {
                return nil, 0, utils.New(http.StatusBadRequest, "invalid label; must be one of: auto, manual, restore")
        }
        if err := s.checkAuthor(ctx, chapterID, authorID); err != nil {
                return nil, 0, err
        }
        checkpoints, total, err := s.repo.FindByChapterID(ctx, chapterID, label, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := make([]dto.CheckpointSummary, 0, len(checkpoints))
        for i := range checkpoints {
                out = append(out, checkpoints[i].ToSummary())
        }
        return out, total, nil
}

// isValidLabel reports whether label is one of the recognised checkpoint
// label constants. Used by List to validate the ?label= query param.
func isValidLabel(label string) bool {
        switch label {
        case LabelAuto, LabelManual, LabelRestore:
                return true
        }
        return false
}

// Restore loads a checkpoint and overwrites the current chapter metadata
// and replaces all paragraphs. After the restore, a new "restore" checkpoint
// is created so the user can undo the restoration.
//
// Restore flow:
//  1. Parse paragraphs from the checkpoint snapshot.
//  2. Update chapter title / summary / arc_id.
//  3. Hard-delete all existing paragraphs + insert from snapshot.
//  4. Update the chapter's denormalized word_count.
//  5. Create a "restore" checkpoint of the restored state.
func (s *Service) Restore(ctx context.Context, authorID, checkpointID string) (dto.CheckpointResponse, error) {
        if authorID == "" {
                return dto.CheckpointResponse{}, utils.ErrUnauthorized
        }

        // Load the source checkpoint.
        cp, err := s.repo.FindByID(ctx, checkpointID)
        if err != nil {
                return dto.CheckpointResponse{}, err
        }
        if err := s.checkAuthor(ctx, cp.ChapterID, authorID); err != nil {
                return dto.CheckpointResponse{}, err
        }

        // Parse paragraphs from snapshot.
        var items []dto.ParagraphSnapshotItem
        if err := json.Unmarshal([]byte(cp.ParagraphsSnapshot), &items); err != nil {
                return dto.CheckpointResponse{}, utils.Wrap(err, http.StatusInternalServerError, "failed to parse checkpoint snapshot")
        }

        // Build ChapterData from checkpoint.
        chData := ChapterData{
                Title:   cp.Title,
                Summary: cp.Summary,
                ArcID:   cp.ArcID,
        }

        // Build ParagraphData from snapshot.
        paras := make([]ParagraphData, 0, len(items))
        for _, item := range items {
                paras = append(paras, ParagraphData{
                        ID:        item.ID,
                        Content:   item.Content,
                        Type:      item.Type,
                        Order:     item.Order,
                        WordCount: item.WordCount,
                })
        }

        // 1. Update chapter metadata.
        if err := s.chapters.UpdateChapter(ctx, cp.ChapterID, chData); err != nil {
                return dto.CheckpointResponse{}, utils.Wrap(err, http.StatusInternalServerError, "failed to restore chapter metadata")
        }

        // 2. Replace all paragraphs (hard-delete + bulk insert in a transaction).
        if err := s.paragraphs.ReplaceAllParagraphs(ctx, cp.ChapterID, paras); err != nil {
                return dto.CheckpointResponse{}, utils.Wrap(err, http.StatusInternalServerError, "failed to restore paragraphs")
        }

        // 3. Recompute the chapter + book denormalized word_count from the restored paragraphs.
        if s.wordCounter != nil {
                if err := s.wordCounter.RecomputeForChapter(ctx, cp.ChapterID); err != nil {
                        s.logger.Warn("checkpoint.Restore: failed to recompute word count",
                                zap.String("chapter_id", cp.ChapterID), zap.Error(err))
                }
        }

        // 4. Create a "restore" checkpoint of the restored state (same content).
        restoreCP := &ChapterCheckpoint{
                ChapterID:          cp.ChapterID,
                Label:              LabelRestore,
                Title:              cp.Title,
                Summary:            cp.Summary,
                ArcID:              cp.ArcID,
                ParagraphsSnapshot: cp.ParagraphsSnapshot,
                WordCount:          cp.WordCount,
                ParagraphCount:     cp.ParagraphCount,
        }
        if err := s.repo.Create(ctx, restoreCP); err != nil {
                s.logger.Warn("checkpoint.Restore: failed to create restore checkpoint", zap.Error(err))
                // Non-fatal: the restore itself succeeded.
        }

        return restoreCP.ToResponse()
}

// Delete removes a checkpoint. Only the chapter's author may delete.
func (s *Service) Delete(ctx context.Context, authorID, id string) error {
        if authorID == "" {
                return utils.ErrUnauthorized
        }
        cp, err := s.repo.FindByID(ctx, id)
        if err != nil {
                return err
        }
        if err := s.checkAuthor(ctx, cp.ChapterID, authorID); err != nil {
                return err
        }
        return s.repo.Delete(ctx, id)
}

// ---------- Internal helpers ----------

// checkAuthor returns utils.ErrNotFound when the requester is not the
// chapter's book author. Fail-safe (ErrForbidden) when no resolver is wired.
func (s *Service) checkAuthor(ctx context.Context, chapterID, authorID string) error {
        if s.authorizer == nil {
                return utils.ErrForbidden
        }
        bookAuthorID, err := s.authorizer.ChapterAuthorID(ctx, chapterID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return utils.ErrNotFound
                }
                return utils.Wrap(err, http.StatusInternalServerError, "lookup chapter author")
        }
        if bookAuthorID != authorID {
                return utils.ErrNotFound
        }
        return nil
}

// validLabel validates and normalizes the checkpoint label.
func validLabel(label string) string {
        switch label {
        case LabelAuto, LabelManual:
                return label
        }
        return LabelAuto
}