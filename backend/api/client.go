// Package api provides a small HTTP client SDK for the writwhit backend.
// Downstream consumers (web frontends, CLI tools, integration tests) use it
// to talk to the API without having to hand-roll JSON encoding, CSRF token
// management, auth-header injection and error-envelope unwrapping.
//
// Filename note: the file is named cilent.go (typo preserved from the
// original rar archive); the package name is `api` (correct).
//
// Usage:
//
//      c := api.NewClient("http://localhost:8080",
//              api.WithAuthToken("ey..."),
//      )
//      resp, err := c.Login(ctx, dto.LoginRequest{...})
//      if err != nil {
//          var ae *api.Error
//          if errors.As(err, &ae) { ... }
//      }
package api

import (
        "bytes"
        "context"
        "encoding/json"
        "fmt"
        "io"
        "net/http"
        "net/http/cookiejar"
        "net/url"
        "strings"
        "time"

        "github.com/writwhit/backend/main/dto"
)

// defaultTimeout bounds how long a single request may take. Override per-call
// via context.WithTimeout, or globally via WithHTTPClient.
const defaultTimeout = 30 * time.Second

// Client is the HTTP SDK for the writwhit backend. It is safe for concurrent
// use by multiple goroutines once constructed. Cookies (CSRF, session) are
// stored in the embedded http.Client's cookie jar.
type Client struct {
        BaseURL    string
        HTTPClient *http.Client
        CSRFToken  string
        AuthToken  string
        UserAgent  string
}

// ClientOption mutates a Client at construction time.
type ClientOption func(*Client)

// WithHTTPClient overrides the default *http.Client (use this to plug in a
// custom transport, cookie jar or timeout). When set, the SDK will NOT add
// its own cookie jar — callers wanting cookie storage must configure one on
// the supplied client.
func WithHTTPClient(c *http.Client) ClientOption {
        return func(cli *Client) {
                cli.HTTPClient = c
        }
}

// WithAuthToken pre-loads the access token (e.g. for resuming a session from
// disk). Subsequent requests will send it as "Authorization: Bearer <token>".
func WithAuthToken(token string) ClientOption {
        return func(cli *Client) {
                cli.AuthToken = token
        }
}

// WithUserAgent sets the User-Agent header sent on every request.
func WithUserAgent(ua string) ClientOption {
        return func(cli *Client) {
                cli.UserAgent = ua
        }
}

// NewClient builds a Client targeting baseURL. A default *http.Client with a
// cookie jar is constructed; override with WithHTTPClient.
func NewClient(baseURL string, opts ...ClientOption) *Client {
        jar, _ := cookiejar.New(nil)
        c := &Client{
                BaseURL:    strings.TrimRight(baseURL, "/"),
                HTTPClient: &http.Client{Jar: jar, Timeout: defaultTimeout},
                UserAgent:  "writwhit-sdk/1.0",
        }
        for _, opt := range opts {
                opt(c)
        }
        return c
}

// SetAuthToken updates the bearer token used on subsequent requests. Call
// this after a successful Login / Register / Refresh.
func (c *Client) SetAuthToken(token string) { c.AuthToken = token }

// SetCSRFToken updates the X-CSRF-Token header value used on subsequent
// unsafe requests. Call this after GetCSRFToken returns a fresh token.
func (c *Client) SetCSRFToken(token string) { c.CSRFToken = token }

// Do is the generic request helper. It encodes body as JSON (when non-nil),
// attaches the auth + CSRF headers when configured, sends the request, and
// decodes the JSON response into out (when non-nil). Envelope-wrapped
// responses (dto.Response{Data: ...}) are unwrapped automatically so out
// receives the inner data. Non-2xx responses are decoded as dto.ErrorResponse
// and returned as *Error (errors.As-compatible).
func (c *Client) Do(ctx context.Context, method, path string, body, out interface{}) error {
        if c == nil || c.HTTPClient == nil {
                return fmt.Errorf("api: nil client or HTTPClient")
        }

        var bodyReader io.Reader
        if body != nil {
                buf, err := json.Marshal(body)
                if err != nil {
                        return fmt.Errorf("api: encode body: %w", err)
                }
                bodyReader = bytes.NewReader(buf)
        }

        fullURL := c.BaseURL + path
        req, err := http.NewRequestWithContext(ctx, method, fullURL, bodyReader)
        if err != nil {
                return fmt.Errorf("api: build request: %w", err)
        }
        if body != nil {
                req.Header.Set("Content-Type", "application/json")
        }
        req.Header.Set("Accept", "application/json")
        if c.AuthToken != "" {
                req.Header.Set("Authorization", "Bearer "+c.AuthToken)
        }
        if c.CSRFToken != "" {
                req.Header.Set("X-CSRF-Token", c.CSRFToken)
        }
        if c.UserAgent != "" {
                req.Header.Set("User-Agent", c.UserAgent)
        }

        resp, err := c.HTTPClient.Do(req)
        if err != nil {
                return fmt.Errorf("api: send request: %w", err)
        }
        defer resp.Body.Close()

        respBytes, err := io.ReadAll(resp.Body)
        if err != nil {
                return fmt.Errorf("api: read response: %w", err)
        }

        if resp.StatusCode >= 400 {
                return parseError(resp.StatusCode, respBytes)
        }

        if out == nil || len(respBytes) == 0 {
                return nil
        }

        // Try envelope unwrap first (dto.Response{Data: ...}). If the body has
        // no "data" field we fall back to direct decode (covers paginated +
        // raw-body responses).
        var env struct {
                Data json.RawMessage `json:"data"`
        }
        if json.Unmarshal(respBytes, &env) == nil && len(env.Data) > 0 {
                if err := json.Unmarshal(env.Data, out); err != nil {
                        return fmt.Errorf("api: decode envelope data: %w", err)
                }
                return nil
        }
        if err := json.Unmarshal(respBytes, out); err != nil {
                return fmt.Errorf("api: decode response: %w", err)
        }
        return nil
}

// parseError builds an *Error from a non-2xx response body. The body is
// expected to be a dto.ErrorResponse envelope; if it isn't, a generic
// *Error is constructed from the status code.
func parseError(status int, body []byte) *Error {
        var er dto.ErrorResponse
        if err := json.Unmarshal(body, &er); err == nil && er.Code != 0 {
                return &Error{
                        Code:    er.Code,
                        Message: er.Message,
                        Details: er.Details,
                        TraceID: er.TraceID,
                }
        }
        return &Error{
                Code:    status,
                Message: http.StatusText(status),
        }
}

// Error is the SDK's error type. It mirrors dto.ErrorResponse so callers
// don't have to import the dto package to inspect failure details.
//
// Use errors.As to unwrap:
//
//      var ae *api.Error
//      if errors.As(err, &ae) {
//          fmt.Println(ae.Code, ae.Message)
//      }
type Error struct {
        Code    int
        Message string
        Details interface{}
        TraceID string
        err     error
}

// Error implements the error interface.
func (e *Error) Error() string {
        if e.err != nil {
                return e.Message + ": " + e.err.Error()
        }
        return e.Message
}

// Unwrap allows errors.Is / errors.As to traverse the underlying cause.
func (e *Error) Unwrap() error { return e.err }

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

// Register sends POST /auth/register and stores the access token on success.
func (c *Client) Register(ctx context.Context, req dto.RegisterRequest) (dto.AuthResponse, error) {
        var resp dto.AuthResponse
        if err := c.Do(ctx, http.MethodPost, "/auth/register", req, &resp); err != nil {
                return dto.AuthResponse{}, err
        }
        c.AuthToken = resp.AccessToken
        return resp, nil
}

// Login sends POST /auth/login and stores the access token on success.
func (c *Client) Login(ctx context.Context, req dto.LoginRequest) (dto.AuthResponse, error) {
        var resp dto.AuthResponse
        if err := c.Do(ctx, http.MethodPost, "/auth/login", req, &resp); err != nil {
                return dto.AuthResponse{}, err
        }
        c.AuthToken = resp.AccessToken
        return resp, nil
}

// Refresh sends POST /auth/refresh with the supplied refresh token. The
// returned AuthResponse contains the new access + refresh pair.
func (c *Client) Refresh(ctx context.Context, refreshToken string) (dto.AuthResponse, error) {
        var resp dto.AuthResponse
        body := dto.RefreshRequest{RefreshToken: refreshToken}
        if err := c.Do(ctx, http.MethodPost, "/auth/refresh", body, &resp); err != nil {
                return dto.AuthResponse{}, err
        }
        c.AuthToken = resp.AccessToken
        return resp, nil
}

// Logout sends POST /auth/logout. allDevices=true revokes every session for
// the user; false revokes only the current session.
func (c *Client) Logout(ctx context.Context, allDevices bool) error {
        body := dto.LogoutRequest{AllDevices: allDevices}
        if err := c.Do(ctx, http.MethodPost, "/auth/logout", body, nil); err != nil {
                return err
        }
        c.AuthToken = ""
        return nil
}

// GetCSRFToken sends GET /csrf/token and stores the returned token on the
// client. The server also sets the writwhit_csrf cookie (managed by the
// underlying cookie jar). Must be called before any unsafe request when
// the client has no CSRF token yet.
func (c *Client) GetCSRFToken(ctx context.Context) (string, error) {
        var resp struct {
                Token  string `json:"token"`
                Header string `json:"header"`
                Cookie string `json:"cookie"`
                Field  string `json:"field"`
        }
        if err := c.Do(ctx, http.MethodGet, "/csrf/token", nil, &resp); err != nil {
                return "", err
        }
        c.CSRFToken = resp.Token
        return resp.Token, nil
}

// RefreshAuth is a convenience wrapper around Refresh that updates the
// client's auth token after a 401. Callers typically catch *Error with
// Code=401, then invoke RefreshAuth with a stored refresh token.
func (c *Client) RefreshAuth(ctx context.Context, refreshToken string) error {
        _, err := c.Refresh(ctx, refreshToken)
        return err
}

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------

// GetMe sends GET /users/me.
func (c *Client) GetMe(ctx context.Context) (dto.UserProfileResponse, error) {
        var resp dto.UserProfileResponse
        if err := c.Do(ctx, http.MethodGet, "/users/me", nil, &resp); err != nil {
                return dto.UserProfileResponse{}, err
        }
        return resp, nil
}

// UpdateMe sends PATCH /users/me.
func (c *Client) UpdateMe(ctx context.Context, req dto.UpdateProfileRequest) (dto.UserResponse, error) {
        var resp dto.UserResponse
        if err := c.Do(ctx, http.MethodPatch, "/users/me", req, &resp); err != nil {
                return dto.UserResponse{}, err
        }
        return resp, nil
}

// ChangePassword sends POST /users/me/password.
func (c *Client) ChangePassword(ctx context.Context, oldPassword, newPassword string) error {
        body := map[string]string{
                "old_password": oldPassword,
                "new_password": newPassword,
        }
        return c.Do(ctx, http.MethodPost, "/users/me/password", body, nil)
}

// DeleteAccount sends DELETE /users/me. The server orchestrates follower
// cleanup in the same request.
func (c *Client) DeleteAccount(ctx context.Context, password string) error {
        body := map[string]string{"password": password}
        if err := c.Do(ctx, http.MethodDelete, "/users/me", body, nil); err != nil {
                return err
        }
        c.AuthToken = ""
        return nil
}

// GetPublicProfile sends GET /users/:username.
func (c *Client) GetPublicProfile(ctx context.Context, username string) (dto.UserProfileResponse, error) {
        var resp dto.UserProfileResponse
        if err := c.Do(ctx, http.MethodGet, "/users/"+url.PathEscape(username), nil, &resp); err != nil {
                return dto.UserProfileResponse{}, err
        }
        return resp, nil
}

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

// ListBooks sends GET /books with pagination.
func (c *Client) ListBooks(ctx context.Context, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/books?page=%d&page_size=%d", page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}

// SearchBooks sends GET /books/search?q=<query>.
func (c *Client) SearchBooks(ctx context.Context, query string, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/books/search?q=%s&page=%d&page_size=%d",
                url.QueryEscape(query), page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}

// GetBook sends GET /books/:id.
func (c *Client) GetBook(ctx context.Context, id string) (dto.BookResponse, error) {
        var resp dto.BookResponse
        if err := c.Do(ctx, http.MethodGet, "/books/"+url.PathEscape(id), nil, &resp); err != nil {
                return dto.BookResponse{}, err
        }
        return resp, nil
}

// CreateBook sends POST /books.
func (c *Client) CreateBook(ctx context.Context, req dto.CreateBookRequest) (dto.BookResponse, error) {
        var resp dto.BookResponse
        if err := c.Do(ctx, http.MethodPost, "/books", req, &resp); err != nil {
                return dto.BookResponse{}, err
        }
        return resp, nil
}

// UpdateBook sends PATCH /books/:id.
func (c *Client) UpdateBook(ctx context.Context, id string, req dto.UpdateBookRequest) (dto.BookResponse, error) {
        var resp dto.BookResponse
        if err := c.Do(ctx, http.MethodPatch, "/books/"+url.PathEscape(id), req, &resp); err != nil {
                return dto.BookResponse{}, err
        }
        return resp, nil
}

// DeleteBook sends DELETE /books/:id.
func (c *Client) DeleteBook(ctx context.Context, id string) error {
        return c.Do(ctx, http.MethodDelete, "/books/"+url.PathEscape(id), nil, nil)
}

// ListBooksByAuthor sends GET /users/:username/books.
func (c *Client) ListBooksByAuthor(ctx context.Context, username string, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/users/%s/books?page=%d&page_size=%d",
                url.PathEscape(username), page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}

// ---------------------------------------------------------------------------
// Chapters
// ---------------------------------------------------------------------------

// ListChaptersByBook sends GET /books/:book_id/chapters.
func (c *Client) ListChaptersByBook(ctx context.Context, bookID string, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/books/%s/chapters?page=%d&page_size=%d",
                url.PathEscape(bookID), page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}

// GetChapter sends GET /chapters/:id.
func (c *Client) GetChapter(ctx context.Context, id string) (dto.ChapterResponse, error) {
        var resp dto.ChapterResponse
        if err := c.Do(ctx, http.MethodGet, "/chapters/"+url.PathEscape(id), nil, &resp); err != nil {
                return dto.ChapterResponse{}, err
        }
        return resp, nil
}

// CreateChapter sends POST /books/:book_id/chapters. The BookID field on req
// is overridden by the path param server-side.
func (c *Client) CreateChapter(ctx context.Context, bookID string, req dto.CreateChapterRequest) (dto.ChapterResponse, error) {
        var resp dto.ChapterResponse
        req.BookID = bookID
        if err := c.Do(ctx, http.MethodPost, "/books/"+url.PathEscape(bookID)+"/chapters", req, &resp); err != nil {
                return dto.ChapterResponse{}, err
        }
        return resp, nil
}

// UpdateChapter sends PATCH /chapters/:id.
func (c *Client) UpdateChapter(ctx context.Context, id string, req dto.UpdateChapterRequest) (dto.ChapterResponse, error) {
        var resp dto.ChapterResponse
        if err := c.Do(ctx, http.MethodPatch, "/chapters/"+url.PathEscape(id), req, &resp); err != nil {
                return dto.ChapterResponse{}, err
        }
        return resp, nil
}

// DeleteChapter sends DELETE /chapters/:id.
func (c *Client) DeleteChapter(ctx context.Context, id string) error {
        return c.Do(ctx, http.MethodDelete, "/chapters/"+url.PathEscape(id), nil, nil)
}

// ReorderChapters sends POST /books/:book_id/chapters/reorder.
// orders maps chapter ID → new order value.
func (c *Client) ReorderChapters(ctx context.Context, bookID string, orders map[string]int) error {
        body := map[string]map[string]int{"orders": orders}
        return c.Do(ctx, http.MethodPost, "/books/"+url.PathEscape(bookID)+"/chapters/reorder", body, nil)
}

// ---------------------------------------------------------------------------
// Paragraphs
// ---------------------------------------------------------------------------

// ListParagraphsByChapter sends GET /chapters/:chapter_id/paragraphs.
func (c *Client) ListParagraphsByChapter(ctx context.Context, chapterID string, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/chapters/%s/paragraphs?page=%d&page_size=%d",
                url.PathEscape(chapterID), page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}

// GetParagraph sends GET /paragraphs/:id.
func (c *Client) GetParagraph(ctx context.Context, id string) (dto.ParagraphResponse, error) {
        var resp dto.ParagraphResponse
        if err := c.Do(ctx, http.MethodGet, "/paragraphs/"+url.PathEscape(id), nil, &resp); err != nil {
                return dto.ParagraphResponse{}, err
        }
        return resp, nil
}

// CreateParagraph sends POST /chapters/:chapter_id/paragraphs.
func (c *Client) CreateParagraph(ctx context.Context, chapterID string, req dto.CreateParagraphRequest) (dto.ParagraphResponse, error) {
        var resp dto.ParagraphResponse
        req.ChapterID = chapterID
        if err := c.Do(ctx, http.MethodPost, "/chapters/"+url.PathEscape(chapterID)+"/paragraphs", req, &resp); err != nil {
                return dto.ParagraphResponse{}, err
        }
        return resp, nil
}

// BulkCreateParagraphs sends POST /chapters/:chapter_id/paragraphs/bulk.
func (c *Client) BulkCreateParagraphs(ctx context.Context, chapterID string, reqs []dto.CreateParagraphRequest) ([]dto.ParagraphResponse, error) {
        var resp []dto.ParagraphResponse
        body := map[string][]dto.CreateParagraphRequest{"paragraphs": reqs}
        if err := c.Do(ctx, http.MethodPost, "/chapters/"+url.PathEscape(chapterID)+"/paragraphs/bulk", body, &resp); err != nil {
                return nil, err
        }
        return resp, nil
}

// UpdateParagraph sends PATCH /paragraphs/:id.
func (c *Client) UpdateParagraph(ctx context.Context, id string, req dto.UpdateParagraphRequest) (dto.ParagraphResponse, error) {
        var resp dto.ParagraphResponse
        if err := c.Do(ctx, http.MethodPatch, "/paragraphs/"+url.PathEscape(id), req, &resp); err != nil {
                return dto.ParagraphResponse{}, err
        }
        return resp, nil
}

// DeleteParagraph sends DELETE /paragraphs/:id.
func (c *Client) DeleteParagraph(ctx context.Context, id string) error {
        return c.Do(ctx, http.MethodDelete, "/paragraphs/"+url.PathEscape(id), nil, nil)
}

// ---------------------------------------------------------------------------
// Arcs
// ---------------------------------------------------------------------------

// ListArcsByBook sends GET /books/:book_id/arcs.
func (c *Client) ListArcsByBook(ctx context.Context, bookID string) ([]dto.ArcResponse, error) {
        var resp struct {
                Items []dto.ArcResponse `json:"items"`
        }
        if err := c.Do(ctx, http.MethodGet, "/books/"+url.PathEscape(bookID)+"/arcs", nil, &resp); err != nil {
                return nil, err
        }
        return resp.Items, nil
}

// GetArc sends GET /arcs/:id.
func (c *Client) GetArc(ctx context.Context, id string) (dto.ArcResponse, error) {
        var resp dto.ArcResponse
        if err := c.Do(ctx, http.MethodGet, "/arcs/"+url.PathEscape(id), nil, &resp); err != nil {
                return dto.ArcResponse{}, err
        }
        return resp, nil
}

// CreateArc sends POST /books/:book_id/arcs.
func (c *Client) CreateArc(ctx context.Context, bookID string, req dto.CreateArcRequest) (dto.ArcResponse, error) {
        var resp dto.ArcResponse
        req.BookID = bookID
        if err := c.Do(ctx, http.MethodPost, "/books/"+url.PathEscape(bookID)+"/arcs", req, &resp); err != nil {
                return dto.ArcResponse{}, err
        }
        return resp, nil
}

// UpdateArc sends PATCH /arcs/:id.
func (c *Client) UpdateArc(ctx context.Context, id string, req dto.UpdateArcRequest) (dto.ArcResponse, error) {
        var resp dto.ArcResponse
        if err := c.Do(ctx, http.MethodPatch, "/arcs/"+url.PathEscape(id), req, &resp); err != nil {
                return dto.ArcResponse{}, err
        }
        return resp, nil
}

// DeleteArc sends DELETE /arcs/:id.
func (c *Client) DeleteArc(ctx context.Context, id string) error {
        return c.Do(ctx, http.MethodDelete, "/arcs/"+url.PathEscape(id), nil, nil)
}

// ReorderArcs sends POST /books/:book_id/arcs/reorder.
func (c *Client) ReorderArcs(ctx context.Context, bookID string, orders map[string]int) error {
        body := map[string]map[string]int{"orders": orders}
        return c.Do(ctx, http.MethodPost, "/books/"+url.PathEscape(bookID)+"/arcs/reorder", body, nil)
}

// ---------------------------------------------------------------------------
// Followers
// ---------------------------------------------------------------------------

// Follow sends POST /users/:username/follow.
func (c *Client) Follow(ctx context.Context, username string) error {
        return c.Do(ctx, http.MethodPost, "/users/"+url.PathEscape(username)+"/follow", nil, nil)
}

// Unfollow sends DELETE /users/:username/follow.
func (c *Client) Unfollow(ctx context.Context, username string) error {
        return c.Do(ctx, http.MethodDelete, "/users/"+url.PathEscape(username)+"/follow", nil, nil)
}

// IsFollowing sends GET /users/:username/follow.
func (c *Client) IsFollowing(ctx context.Context, username string) (bool, error) {
        var resp struct {
                Following bool `json:"following"`
        }
        if err := c.Do(ctx, http.MethodGet, "/users/"+url.PathEscape(username)+"/follow", nil, &resp); err != nil {
                return false, err
        }
        return resp.Following, nil
}

// ListFollowers sends GET /users/:username/followers.
func (c *Client) ListFollowers(ctx context.Context, username string, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/users/%s/followers?page=%d&page_size=%d",
                url.PathEscape(username), page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}

// ListFollowing sends GET /users/:username/following.
func (c *Client) ListFollowing(ctx context.Context, username string, page, pageSize int) (dto.PaginatedResponse, error) {
        var resp dto.PaginatedResponse
        path := fmt.Sprintf("/users/%s/following?page=%d&page_size=%d",
                url.PathEscape(username), page, pageSize)
        if err := c.Do(ctx, http.MethodGet, path, nil, &resp); err != nil {
                return dto.PaginatedResponse{}, err
        }
        return resp, nil
}
