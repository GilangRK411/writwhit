// Package storage wraps the Cloudinary Go SDK so the rest of the writwhit
// backend can upload / delete media blobs (user avatars, book covers,
// paragraph images for light-novel style content) without importing the
// Cloudinary client directly.
//
// Only the resulting media URL is stored in the database — the binary blob
// lives in Cloudinary. Public IDs are deterministic per entity so re-upload
// overwrites the previous asset (no orphaned files on update).
//
// When Cloudinary credentials are missing (development), New returns a nil
// client; upload endpoints should detect this and return 503.
package storage

import (
        "context"
        "fmt"
        "io"
        "mime/multipart"
        "strings"

        "github.com/cloudinary/cloudinary-go/v2"
        "github.com/cloudinary/cloudinary-go/v2/api/uploader"
)

// Config holds the Cloudinary connection parameters.
type Config struct {
        CloudName    string
        APIKey       string
        APISecret    string
        FolderPrefix string // prepended to every public ID, e.g. "writwhit"
}

// Client wraps the Cloudinary SDK with the writwhit folder convention.
type Client struct {
        cld *cloudinary.Cloudinary
        cfg Config
}

// New builds a Cloudinary client. Returns (nil, nil) when credentials are
// missing — callers should treat a nil *Client as "storage disabled" and
// reject upload endpoints with 503.
func New(cfg Config) (*Client, error) {
        if cfg.CloudName == "" || cfg.APIKey == "" || cfg.APISecret == "" {
                return nil, nil // storage disabled — not an error
        }
        cld, err := cloudinary.NewFromParams(cfg.CloudName, cfg.APIKey, cfg.APISecret)
        if err != nil {
                return nil, fmt.Errorf("storage: init cloudinary: %w", err)
        }
        return &Client{cld: cld, cfg: cfg}, nil
}

// Enabled reports whether the client is wired and ready to accept uploads.
func (c *Client) Enabled() bool {
        return c != nil && c.cld != nil
}

// Upload uploads the contents of reader to Cloudinary under the given public
// ID (relative to FolderPrefix). Returns the secure URL of the uploaded
// asset. When FolderPrefix is "writwhit" and publicID is "avatars/user-123",
// the Cloudinary public ID becomes "writwhit/avatars/user-123".
func (c *Client) Upload(ctx context.Context, reader io.Reader, publicID string) (string, error) {
        if !c.Enabled() {
                return "", fmt.Errorf("storage: cloudinary not configured")
        }
        fullID := c.fullPublicID(publicID)
        overwrite := true
        resp, err := c.cld.Upload.Upload(ctx, reader, uploader.UploadParams{
                PublicID:  fullID,
                Overwrite: &overwrite,
        })
        if err != nil {
                return "", fmt.Errorf("storage: upload %q: %w", fullID, err)
        }
        return resp.SecureURL, nil
}

// Delete removes the asset identified by publicID from Cloudinary. Idempotent
// — deleting a non-existent asset is not an error.
func (c *Client) Delete(ctx context.Context, publicID string) error {
        if !c.Enabled() {
                return fmt.Errorf("storage: cloudinary not configured")
        }
        fullID := c.fullPublicID(publicID)
        _, err := c.cld.Upload.Destroy(ctx, uploader.DestroyParams{
                PublicID: fullID,
        })
        if err != nil {
                return fmt.Errorf("storage: delete %q: %w", fullID, err)
        }
        return nil
}

// fullPublicID prepends the configured folder prefix.
func (c *Client) fullPublicID(publicID string) string {
        if c.cfg.FolderPrefix == "" {
                return publicID
        }
        return c.cfg.FolderPrefix + "/" + publicID
}

// --- Deterministic public-ID helpers ---
//
// Using entity-based public IDs means re-upload overwrites the previous
// asset (no orphaned files) and delete can reconstruct the ID from the
// entity without an extra DB column.

// AvatarPublicID returns the Cloudinary public ID for a user's avatar.
func AvatarPublicID(userID string) string { return "avatars/" + userID }

// CoverProfilePublicID returns the Cloudinary public ID for a user's profile cover / banner image.
func CoverProfilePublicID(userID string) string { return "cover_profiles/" + userID }

// CoverPublicID returns the Cloudinary public ID for a book's cover.
func CoverPublicID(bookID string) string { return "covers/" + bookID }

// ParagraphMediaPublicID returns the Cloudinary public ID for a paragraph's
// image.
func ParagraphMediaPublicID(paragraphID string) string {
        return "paragraphs/" + paragraphID
}

// CharacterPhotoPublicID returns the Cloudinary public ID for a book
// character's photo.
func CharacterPhotoPublicID(characterID string) string {
        return "characters/" + characterID
}

// --- Validation helpers ---

// MaxImageSize is the maximum allowed upload size (10 MB).
const MaxImageSize = 10 * 1024 * 1024

// allowedImageTypes maps MIME type → file extension.
var allowedImageTypes = map[string]string{
        "image/jpg":  "jpg",
        "image/jpeg": "jpeg",
        "image/png":  "png",
        "image/avif": "avif",
        "image/webp": "webp",
        "image/gif":  "gif",
        "image/apng": "apng",
}

// ValidateImage checks that a multipart-uploaded file is a supported image
// type within the size limit. Returns the canonical extension on success.
func ValidateImage(fh *multipart.FileHeader) (string, error) {
        if fh == nil {
                return "", fmt.Errorf("storage: nil file header")
        }
        if fh.Size > MaxImageSize {
                return "", fmt.Errorf("storage: file too large (%d bytes, max %d)", fh.Size, MaxImageSize)
        }
        ct := fh.Header.Get("Content-Type")
        ext, ok := allowedImageTypes[ct]
        if !ok {
                allowed := make([]string, 0, len(allowedImageTypes))
                for k := range allowedImageTypes {
                        allowed = append(allowed, k)
                }
                return "", fmt.Errorf("storage: unsupported content type %q (allowed: %s)", ct, strings.Join(allowed, ", "))
        }
        return ext, nil
}
