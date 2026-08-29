// Package middleware — adult.go provides the AdultContentGuard, the
// central 18+ gate for entity-level read routes. It complements the
// viewer-aware listing filters in book.Service: listings hide adult_mode
// books from non-adult viewers, and this guard hides the entities
// themselves (book detail, chapters, paragraphs, arcs, characters,
// comments, like/upvote/rating counts) the same way.
//
// The guard resolves the route entity (book / chapter / arc / paragraph)
// to its parent book's adult_mode + authorID via the AdultEntityResolver
// interface, then decides visibility:
//
//   - book not adult-only            → allowed (no age requirement)
//   - viewer is the book's author    → allowed (owners manage their books)
//   - viewer is a verified adult(18+)→ allowed
//   - everyone else (including anonymous and unknown birth date) → 404
//
package middleware

import (
	"context"

	"github.com/gin-gonic/gin"

	"github.com/writwhit/backend/main/utils"
)

// Entity kinds understood by AdultEntityResolver implementations.
const (
	AdultEntityBook      = "book"
	AdultEntityChapter   = "chapter"
	AdultEntityArc       = "arc"
	AdultEntityParagraph = "paragraph"
)

// AdultViewerPolicy reports whether a viewer may view adult-mode content.
// Satisfied by the same wiring adapter that satisfies book.ViewerPolicy
// (user.Repository + user.IsAdult). When nil, adult content is hidden from
// everyone except the author.
type AdultViewerPolicy interface {
	CanViewAdult(ctx context.Context, userID string) (bool, error)
}

// AdultEntityResolver maps a route entity (kind + id) to its parent book's
// adult_mode flag and authorID. Implementations live in the router wiring
// layer (which can see every controller) to keep this package free of
// controller imports.
type AdultEntityResolver interface {
	// AdultBook returns (adultMode, authorID) for the entity identified by
	// kind (AdultEntity* constant) and id. A unknown id returns an error —
	// the guard then defers to the route handler for its own 404.
	AdultBook(ctx context.Context, kind, id string) (adultMode bool, authorID string, err error)
}

// AdultContentGuard gates entity read routes on the parent book's
// adult_mode flag and the viewer's age. Constructed by the router wiring
// layer; routes attach it via Guard(kind, param).
type AdultContentGuard struct {
	entities AdultEntityResolver
	viewers  AdultViewerPolicy
}

// NewAdultContentGuard builds the guard. entities must be non-nil for the
// guard to have any effect; viewers may be nil (adult content is then only
// visible to the author).
func NewAdultContentGuard(entities AdultEntityResolver, viewers AdultViewerPolicy) *AdultContentGuard {
	return &AdultContentGuard{entities: entities, viewers: viewers}
}

// Guard returns a gin.HandlerFunc for routes that address an entity via
// c.Param(param) — e.g. Guard(AdultEntityChapter, "id") for
// GET /chapters/:id. Install it AFTER OptionalAuth so UserID(c) is
// populated for authenticated viewers.
func (g *AdultContentGuard) Guard(kind, param string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if g.entities == nil {
			// Misconfiguration — fail open rather than take every book
			// route down; the wiring layer always supplies a resolver.
			c.Next()
			return
		}
		id := c.Param(param)
		if id == "" {
			c.Next()
			return
		}
		adult, authorID, err := g.entities.AdultBook(c.Request.Context(), kind, id)
		if err != nil {
			// Unknown / deleted entity — let the handler produce its own 404.
			c.Next()
			return
		}
		if !adult {
			c.Next()
			return
		}
		viewer := UserID(c)
		// The author always sees their own book (they must be able to turn
		// adult mode off or manage its content).
		if viewer != "" && viewer == authorID {
			c.Next()
			return
		}
		ok := false
		if g.viewers != nil && viewer != "" {
			ok, err = g.viewers.CanViewAdult(c.Request.Context(), viewer)
			if err != nil {
				// Fail closed on resolver errors.
				ok = false
			}
		}
		if !ok {
			// Don't leak the existence of adult books to under-age viewers.
			utils.Error(c, utils.ErrNotFound)
			c.Abort()
			return
		}
		c.Next()
	}
}
