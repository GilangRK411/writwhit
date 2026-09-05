// Package utils — html.go provides HTML sanitisation + text extraction for
// paragraph content stored as HTML (Opsi A: rich text via HTML in the
// existing Content column, no schema change).
//
// Sanitisation uses bluemonday (github.com/microcosm-cc/bluemonday) — the de
// facto Go HTML sanitizer (used by Hugo, etc.). The base policy is UGCPolicy
// (User-Generated Content), which whitelists common formatting tags (b, i, u,
// strong, em, p, span, div, br, h1-h6, ul, ol, li, a, img, blockquote, pre,
// code, etc.) and strips everything dangerous (script, iframe, object, embed,
// on* event handlers, javascript: URIs). The UGCPolicy is extended to allow
// the `style` attribute on inline + block elements so users can set text
// colour + alignment (CSS itself is low-risk in modern browsers; bluemonday
// still strips the dangerous tags regardless of style).
//
// Text extraction uses golang.org/x/net/html (the standard HTML5 parser used
// by bluemonday internally) to walk the sanitised HTML tree and collect text
// nodes — producing plain text with HTML entities decoded (e.g. &amp; → &).
// <script> and <style> subtrees are skipped defensively even though the
// sanitiser already removed them.
//
// CountWords: extract visible text → split on whitespace → count. This keeps
// word_count accurate for HTML content (tags + attributes are not counted as
// words). The sanitiser MUST run first so stored HTML is safe to parse.
package utils

import (
	"regexp"
	"strings"

	"github.com/microcosm-cc/bluemonday"
	"golang.org/x/net/html"
)

// sanitizer is the strict UGCPolicy + style-attribute policy used to clean
// user-supplied HTML before it is persisted. Constructed once at init() so
// the policy compilation cost is paid a single time.
var sanitizer *bluemonday.Policy

func init() {
	p := bluemonday.UGCPolicy()

	p.AllowStyles("text-align").
		MatchingEnum("left", "center", "right", "justify").
		OnElements("p", "div", "h1", "h2", "h3", "h4", "h5", "h6")

	p.AllowStyles("color").
		Matching(regexp.MustCompile(`(?i)^#([0-9a-f]{3}|[0-9a-f]{6})$|^rgb\([0-9]+,\s*[0-9]+,\s*[0-9]+\)$|^[a-z]+$`)).
		OnElements(
			"span", "p", "div", "b", "i", "u", "strong", "em",
			"h1", "h2", "h3", "h4", "h5", "h6",
			"blockquote", "pre", "code",
		)
	sanitizer = p
}

// SanitizeHTML cleans input HTML using the strict UGCPolicy + style policy.
// Dangerous elements (script, iframe, on* handlers, javascript: URIs) are
// stripped; only whitelisted formatting tags survive. Returns the safe HTML
// suitable for storage in the paragraphs.content column.
func SanitizeHTML(input string) string {
	if input == "" {
		return ""
	}
	return sanitizer.Sanitize(input)
}

// ExtractText parses HTML and returns the visible text content (tags stripped,
// HTML entities decoded). <script> and <style> subtrees are skipped. Returns
// the input as-is (fallback) when the HTML is malformed enough to fail the
// parser — the parser is lenient (HTML5 spec) so this rarely happens.
func ExtractText(htmlStr string) string {
	if htmlStr == "" {
		return ""
	}
	doc, err := html.Parse(strings.NewReader(htmlStr))
	if err != nil {
		return htmlStr
	}
	var sb strings.Builder
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.ElementNode && (n.Data == "script" || n.Data == "style") {
			return
		}
		if n.Type == html.TextNode {
			sb.WriteString(n.Data)
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(doc)
	return sb.String()
}

// CountWords returns the word count of the VISIBLE TEXT in the given HTML.
// Tags + attributes are NOT counted as words; HTML entities are decoded
// before counting (e.g. "Tom &amp; Jerry" counts as 3 words, not 4).
func CountWords(htmlStr string) int {
	text := ExtractText(htmlStr)
	return len(strings.Fields(text))
}
