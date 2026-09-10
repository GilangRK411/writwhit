// Package utils — language.go provides ISO 639-1 language code normalisation
// for the Book.Language field. The frontend sends a human-readable language
// name (e.g. "Indonesian", "English"); this package normalises it to the
// 2-letter code stored in the DB (e.g. "id", "en").
package utils

import "strings"

// Language describes a supported language with its ISO 639-1 code, English
// name, and native name (for display in the frontend language picker).
type Language struct {
	Code       string
	Name       string
	NativeName string
}

// SupportedLanguages is the whitelist of languages a book may be written in.
// Indexed by lowercased name (English + native) and by code for O(1) lookup.
var SupportedLanguages = []Language{
	{Code: "en", Name: "English", NativeName: "English"},
	{Code: "es", Name: "Spanish", NativeName: "Español"},
	{Code: "zh", Name: "Chinese", NativeName: "中文"},
	{Code: "hi", Name: "Hindi", NativeName: "हिन्दी"},
	{Code: "ar", Name: "Arabic", NativeName: "العربية"},
	{Code: "pt", Name: "Portuguese", NativeName: "Português"},
	{Code: "id", Name: "Indonesian", NativeName: "Bahasa Indonesia"},
	{Code: "fr", Name: "French", NativeName: "Français"},
	{Code: "ja", Name: "Japanese", NativeName: "日本語"},
	{Code: "ko", Name: "Korean", NativeName: "한국어"},
	{Code: "de", Name: "German", NativeName: "Deutsch"},
	{Code: "tr", Name: "Turkish", NativeName: "Türkçe"},
	{Code: "vi", Name: "Vietnamese", NativeName: "Tiếng Việt"},
	{Code: "it", Name: "Italian", NativeName: "Italiano"},
	{Code: "ru", Name: "Russian", NativeName: "Русский"},
}

// supportedLanguagesByCode maps lowercase ISO 639-1 code → Language.
// Populated once at init() from SupportedLanguages.
var supportedLanguagesByCode map[string]Language

// supportedLanguagesByName maps lowercased name (English or native) → Language.
// Populated once at init() from SupportedLanguages.
var supportedLanguagesByName map[string]Language

func init() {
	supportedLanguagesByCode = make(map[string]Language, len(SupportedLanguages))
	supportedLanguagesByName = make(map[string]Language, len(SupportedLanguages)*2)
	for _, lang := range SupportedLanguages {
		supportedLanguagesByCode[strings.ToLower(lang.Code)] = lang
		supportedLanguagesByName[strings.ToLower(lang.Name)] = lang
		supportedLanguagesByName[strings.ToLower(lang.NativeName)] = lang
	}
}

// NormalizeLanguage converts a user-supplied language string into the canonical
// ISO 639-1 code stored in the DB. Accepts:
//   - ISO 639-1 code (case-insensitive): "en", "ID", "Ja"
//   - English name (case-insensitive): "English", "indonesian"
//   - Native name (case-insensitive): "Bahasa Indonesia", "español", "日本語"
func NormalizeLanguage(input string) (string, bool) {
	if input == "" {
		return "en", true
	}
	lookup := strings.ToLower(strings.TrimSpace(input))
	if lang, ok := supportedLanguagesByCode[lookup]; ok {
		return lang.Code, true
	}
	if lang, ok := supportedLanguagesByName[lookup]; ok {
		return lang.Code, true
	}
	return "", false
}

// IsValidLanguage reports whether code is a supported ISO 639-1 language code.
// Case-insensitive. Used by validators that want to reject unknown codes
// (e.g. when a raw code is sent directly rather than via a name).
func IsValidLanguage(code string) bool {
	_, ok := supportedLanguagesByCode[strings.ToLower(strings.TrimSpace(code))]
	return ok
}
