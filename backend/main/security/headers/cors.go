// Package headers hosts the CORS configuration helper. It translates the
// CORSConfig struct exposed by the config package into a gin-contrib/cors
// Config that can be passed to cors.New(). It also exposes IsOriginAllowed
// for middleware that needs to perform runtime origin checks (e.g. websocket
// handshake).
package headers

import (
	"time"

	"github.com/gin-contrib/cors"
	"github.com/writwhit/backend/main/config"
)

// CORSConfig is the canonical writwhit CORS configuration.
type CORSConfig struct {
	AllowOrigins     []string
	AllowMethods     []string
	AllowHeaders     []string
	ExposeHeaders    []string
	AllowCredentials bool
	MaxAge           time.Duration
}

// DefaultCORSConfig builds a CORSConfig from the config-driven values,
// supplying sane defaults for fields the config package doesn't expose
// (ExposeHeaders, AllowCredentials, MaxAge).
func DefaultCORSConfig(cfg *config.Config) *CORSConfig {
	if cfg == nil {
		return &CORSConfig{
			AllowOrigins:     []string{"*"},
			AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
			AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
			ExposeHeaders:    []string{"X-Request-ID", "X-Total-Count"},
			AllowCredentials: false,
			MaxAge:           12 * time.Hour,
		}
	}
	c := &CORSConfig{
		AllowOrigins:     cfg.CORS.AllowOrigins,
		AllowMethods:     cfg.CORS.AllowMethods,
		AllowHeaders:     cfg.CORS.AllowHeaders,
		ExposeHeaders:    []string{"X-Request-ID", "X-Total-Count"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}
	// gin-contrib/cors disallows AllowOrigins=["*"] together with
	// AllowCredentials=true; fall back to a wildcard config with credentials
	// disabled if the operator asked for both.
	if len(c.AllowOrigins) == 1 && c.AllowOrigins[0] == "*" && c.AllowCredentials {
		c.AllowCredentials = false
	}
	return c
}

// ToGinOptions converts the CORSConfig into a gin-contrib/cors Config ready
// to be passed to cors.New().
func (c *CORSConfig) ToGinOptions() cors.Config {
	return cors.Config{
		AllowOrigins:     c.AllowOrigins,
		AllowMethods:     c.AllowMethods,
		AllowHeaders:     c.AllowHeaders,
		ExposeHeaders:    c.ExposeHeaders,
		AllowCredentials: c.AllowCredentials,
		MaxAge:           c.MaxAge,
	}
}

// IsOriginAllowed returns true iff origin matches an entry in AllowOrigins,
// or AllowOrigins contains the wildcard "*".
func (c *CORSConfig) IsOriginAllowed(origin string) bool {
	for _, o := range c.AllowOrigins {
		if o == "*" || o == origin {
			return true
		}
	}
	return false
}
