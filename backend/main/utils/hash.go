// Package utils — hash.go provides password hashing and API-key hashing
// primitives used by the auth flow. bcrypt is used for human-entered
// passwords (adaptive cost); sha256+salt is used for deterministic
// identifier hashing (API keys, fingerprint hashes) where reversibility
// is not required but consistency across lookups is.
package utils

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"

	"golang.org/x/crypto/bcrypt"
)

// HashPassword hashes a plaintext password using bcrypt with the default
// cost (bcrypt.DefaultCost). Callers must treat the returned string as an
// opaque value and store it as-is in the user record.
func HashPassword(password string) (string, error) {
	if password == "" {
		return "", fmt.Errorf("password must not be empty")
	}
	b, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", fmt.Errorf("bcrypt hash: %w", err)
	}
	return string(b), nil
}

// CheckPassword compares a stored bcrypt hash against a plaintext password.
// It returns nil on a match and an error otherwise (including malformed hash).
func CheckPassword(hash, password string) error {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
}

// GenerateSalt returns length random bytes encoded as base64 (URL-safe).
// Callers should pass length >= 16 for cryptographic use.
func GenerateSalt(length int) (string, error) {
	if length <= 0 {
		return "", fmt.Errorf("salt length must be positive")
	}
	b := make([]byte, length)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("rand read: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// HashString returns the sha256 hex digest of salt||s. Used for
// deterministic hashing where a salt column is stored alongside the digest
// (e.g. fingerprint hashes, API keys).
func HashString(s, salt string) string {
	sum := sha256.Sum256([]byte(salt + s))
	return hex.EncodeToString(sum[:])
}

// HashAPIKey returns the canonical hashed form of an API key for storage
// and lookup. The same input always yields the same output, so the
// plaintext key is never persisted.
func HashAPIKey(key string) string {
	// Use a fixed application-level prefix as the salt so the same key always
	// hashes identically across services. For per-user API keys callers may
	// prefer HashString(key, userSalt) for an additional layer.
	return HashString(key, "writwhit-api-key-v1")
}
