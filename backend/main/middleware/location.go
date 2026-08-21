// Package middleware — recommendation.go auto-detects the user's timezone +
// locale from their IP address (via ipinfo.io) and caches the result in
// cookies so subsequent requests don't need to re-geolocate.
//
// Detection priority (first non-empty wins):
//
//  1. Cookie writwhit_tz / writwhit_locale / writwhit_locale_default
//     (already set from a previous geolocation)
//  2. Header X-Timezone / X-Locale (frontend override)
//  3. IP geolocation via ipinfo.io (auto, cached per-IP in memory)
//  4. Hard-coded defaults (UTC / en-US / en)
//
// When geolocation runs (step 3), the results are written as response cookies
// (max-age 30 days) so the browser sends them on every subsequent request.
// This means the first request from a new visitor triggers one HTTP call to
// ipinfo.io; all future requests read from cookies — zero external calls.
//
// The in-memory IP→geo cache (geoCache) has a TTL of 24 hours and is
// concurrency-safe (sync.RWMutex). Private/loopback IPs skip geolocation
// (they can't be geolocated — use defaults instead).
package middleware

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// Cookie names.
const (
	CookieTimezone      = "writwhit_tz"
	CookieLocale        = "writwhit_locale"
	CookieLocaleDefault = "writwhit_locale_default"
)

// Context keys.
const (
	ctxKeyTimezone      = "timezone"
	ctxKeyLocale        = "locale"
	ctxKeyLocaleDefault = "locale_default"
)

// Default preference values used when all detection methods fail.
const (
	DefaultTimezone       = "UTC"
	DefaultLocale         = "en-US"
	DefaultLocaleFallback = "en"
)

// geoCacheTTL is how long an IP→geo mapping stays in the in-memory cache.
const geoCacheTTL = 24 * time.Hour

// geoCacheCookieMaxAge is the max-age (seconds) of the response cookies set
// after a successful geolocation. 30 days.
const geoCacheCookieMaxAge = 30 * 24 * 60 * 60

// geoCacheEntry caches the geolocation result for one IP.
type geoCacheEntry struct {
	timezone string
	locale   string
	expires  time.Time
}

// geoCache is a concurrency-safe in-memory IP→geo cache. It avoids
// re-calling ipinfo.io on every request from the same IP.
var (
	geoCache   = make(map[string]geoCacheEntry)
	geoCacheMu sync.RWMutex
)

// geoLookupTimeout bounds the external HTTP call to ipinfo.io.
const geoLookupTimeout = 3 * time.Second

// ipInfoResponse is the JSON shape returned by ipinfo.io/<ip>/json.
type ipInfoResponse struct {
	Timezone string `json:"timezone"`
	Country  string `json:"country"` // IPinfo returns ISO 2-letter code here (e.g., "ID")
	Bogon    bool   `json:"bogon"`   // True if it's an unroutable/private IP
}

// CookiesMiddleware auto-detects timezone + locale from cookies, headers, or
// IP geolocation, then publishes the values on the gin context. When
// geolocation runs, the results are set as response cookies so subsequent
// requests skip the external call.
func CookiesMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// 1. Try cookies first.
		tz := getCookie(c, CookieTimezone, "")
		locale := getCookie(c, CookieLocale, "")
		localeDefault := getCookie(c, CookieLocaleDefault, "")

		// 2. Try headers (frontend override).
		if tz == "" {
			tz = c.GetHeader("X-Timezone")
		}
		if locale == "" {
			locale = c.GetHeader("X-Locale")
		}

		// 3. If still missing, geolocate from IP.
		needGeo := tz == "" || locale == ""
		if needGeo {
			ip := clientIPForGeo(c)
			geo := lookupGeo(ip)

			if tz == "" {
				tz = geo.timezone
			}
			if locale == "" {
				locale = geo.locale
			}
			if localeDefault == "" {
				// Derive locale_default from the detected locale's language
				// prefix (e.g. "id-ID" → "id"). If detection failed, use "en".
				localeDefault = extractLangPrefix(geo.locale)
			}

			// Set response cookies so the browser sends them next time.
			setGeoCookie(c, CookieTimezone, tz)
			setGeoCookie(c, CookieLocale, locale)
			setGeoCookie(c, CookieLocaleDefault, localeDefault)
		}

		// 4. Fill remaining empties with defaults.
		if tz == "" {
			tz = DefaultTimezone
		}
		if locale == "" {
			locale = DefaultLocale
		}
		if localeDefault == "" {
			localeDefault = DefaultLocaleFallback
		}

		c.Set(ctxKeyTimezone, tz)
		c.Set(ctxKeyLocale, locale)
		c.Set(ctxKeyLocaleDefault, localeDefault)
		c.Next()
	}
}

// clientIPForGeo extracts the client IP for geolocation purposes. It honours
// X-Forwarded-For / X-Real-IP (via ClientIP helper) and falls back to the
// TCP peer address. Loopback / private IPs return "" (skip geolocation).
func clientIPForGeo(c *gin.Context) string {
	ip := c.ClientIP() // Gunakan bawaan Gin langsung jika Anda tidak punya helper custom ClientIP
	if ip == "" {
		return ""
	}
	parsed := net.ParseIP(ip)
	if parsed == nil {
		return ""
	}
	// Skip loopback + private IPs — they can't be geolocated.
	if parsed.IsLoopback() || parsed.IsPrivate() || parsed.IsLinkLocalUnicast() {
		return ""
	}
	return ip
}

// lookupGeo checks the in-memory cache first; on miss, calls ipinfo.io.
// Returns defaults on any failure (network error, private IP, API fail).
func lookupGeo(ip string) geoCacheEntry {
	if ip == "" {
		return defaultGeo()
	}

	// Fast path: cache hit.
	geoCacheMu.RLock()
	entry, ok := geoCache[ip]
	geoCacheMu.RUnlock()
	if ok && time.Now().Before(entry.expires) {
		return entry
	}

	// Slow path: HTTP call to ipinfo.io.
	geo := geolocateViaAPI(ip)

	// Cache the result (even failures — cache the defaults so we don't
	// hammer the API on every request from an unresolvable IP).
	geoCacheMu.Lock()
	geoCache[ip] = geo
	geoCacheMu.Unlock()

	return geo
}

// geolocateViaAPI calls ipinfo.io/<ip>/json and maps the response to a
// geoCacheEntry. On any error, returns defaults.
func geolocateViaAPI(ip string) geoCacheEntry {
	ctx, cancel := context.WithTimeout(context.Background(), geoLookupTimeout)
	defer cancel()

	// Gunakan API IPinfo. Anda bisa menambahkan `?token=YOUR_TOKEN` jika nanti Anda mendaftar.
	url := fmt.Sprintf("https://ipinfo.io/%s/json", ip)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return defaultGeo()
	}

	// Disarankan menambahkan header User-Agent untuk layanan gratis
	req.Header.Set("User-Agent", "WritWhit-Geolocation-Middleware/1.0")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return defaultGeo()
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return defaultGeo()
	}

	var apiResp ipInfoResponse
	if err := json.NewDecoder(resp.Body).Decode(&apiResp); err != nil {
		return defaultGeo()
	}
	
	// Jika IPinfo mengembalikan status bogon (IP internal/lokal) atau negara kosong
	if apiResp.Bogon || apiResp.Country == "" {
		return defaultGeo()
	}

	// Map IPinfo's country code (e.g. "ID") to BCP-47 locale (e.g. "id-ID").
	locale := countryCodeToLocale(apiResp.Country)
	tz := apiResp.Timezone
	if tz == "" {
		tz = DefaultTimezone
	}

	return geoCacheEntry{
		timezone: tz,
		locale:   locale,
		expires:  time.Now().Add(geoCacheTTL),
	}
}

// countryCodeToLocale maps an ISO 3166-1 alpha-2 country code to a BCP-47
// locale tag. Falls back to "en-US" for unmapped countries.
func countryCodeToLocale(cc string) string {
	if cc == "" {
		return DefaultLocale
	}
	// Common mappings. Extend as needed.
	locales := map[string]string{
		"ID": "id-ID",
		"US": "en-US",
		"GB": "en-GB",
		"AU": "en-AU",
		"CA": "en-CA",
		"JP": "ja-JP",
		"KR": "ko-KR",
		"CN": "zh-CN",
		"TW": "zh-TW",
		"HK": "zh-HK",
		"TH": "th-TH",
		"VN": "vi-VN",
		"MY": "ms-MY",
		"SG": "en-SG",
		"PH": "fil-PH",
		"IN": "hi-IN",
		"DE": "de-DE",
		"FR": "fr-FR",
		"ES": "es-ES",
		"IT": "it-IT",
		"PT": "pt-PT",
		"BR": "pt-BR",
		"RU": "ru-RU",
		"NL": "nl-NL",
		"PL": "pl-PL",
		"TR": "tr-TR",
		"SA": "ar-SA",
		"AE": "ar-AE",
		"EG": "ar-EG",
		"MX": "es-MX",
		"AR": "es-AR",
	}
	if v, ok := locales[cc]; ok {
		return v
	}
	return DefaultLocale
}

// extractLangPrefix returns the language prefix from a BCP-47 locale tag
// (e.g. "id-ID" → "id", "en-US" → "en"). Falls back to "en".
func extractLangPrefix(locale string) string {
	if locale == "" {
		return DefaultLocaleFallback
	}
	for i, r := range locale {
		if r == '-' || r == '_' {
			if i > 0 {
				return locale[:i]
			}
		}
	}
	return locale
}

// defaultGeo returns a geoCacheEntry with default values.
func defaultGeo() geoCacheEntry {
	return geoCacheEntry{
		timezone: DefaultTimezone,
		locale:   DefaultLocale,
		expires:  time.Now().Add(geoCacheTTL),
	}
}

// setGeoCookie writes a Set-Cookie header with max-age 30 days, path "/",
// HttpOnly=false (so frontend JS can read it if needed), SameSite=Lax.
func setGeoCookie(c *gin.Context, name, value string) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     "/",
		MaxAge:   geoCacheCookieMaxAge,
		HttpOnly: false,
		SameSite: http.SameSiteLaxMode,
	})
}

// getCookie reads a cookie by name; returns def when the cookie is missing
// or empty.
func getCookie(c *gin.Context, name, def string) string {
	v, err := c.Cookie(name)
	if err != nil || v == "" {
		return def
	}
	return v
}

// --- Context accessors (used by handlers/services) ---

// Timezone returns the user's IANA timezone (e.g. "Asia/Jakarta"). Falls
// back to "UTC" when the cookie middleware didn't run.
func Timezone(c *gin.Context) string {
	return stringFromCtxWithDefault(c, ctxKeyTimezone, DefaultTimezone)
}

// Locale returns the user's preferred locale (e.g. "id-ID"). Falls back to
// "en-US".
func Locale(c *gin.Context) string {
	return stringFromCtxWithDefault(c, ctxKeyLocale, DefaultLocale)
}

// LocaleDefault returns the fallback locale (e.g. "en"). Falls back to "en".
func LocaleDefault(c *gin.Context) string {
	return stringFromCtxWithDefault(c, ctxKeyLocaleDefault, DefaultLocaleFallback)
}

// stringFromCtxWithDefault fetches a string value from the gin context, returning def
// when the key is missing or holds a non-string value.
func stringFromCtxWithDefault(c *gin.Context, key, def string) string {
	v, ok := c.Get(key)
	if !ok || v == nil {
		return def
	}
	if s, ok := v.(string); ok && s != "" {
		return s
	}
	return def
}