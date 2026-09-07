// Package mailer provides a minimal email-sending abstraction for the
// writwhit backend. The interface is consumed by user.Service to send
// verification + password-reset emails; the concrete implementation is
// selected by the wiring layer based on config (SMTP in production, noop in
// development).
//
// Design: the Mailer interface is nil-safe — a nil *Mailer is a no-op so the
// user service can omit email dispatch in tests without conditional branches.
// Send is synchronous from the caller's perspective; the user service wraps
// the call in a goroutine so the HTTP request is not blocked on SMTP latency.
package mailer

// Mailer is the email-sending abstraction. Implementations MUST be safe for
// concurrent use.
type Mailer interface {
	// Send delivers a single message. Returns an error when delivery fails.
	Send(msg Message) error
	// Enabled reports whether the mailer is wired and ready to send. When
	// false, Send returns a "mailer disabled" error.
	Enabled() bool
}

// Message is the email payload. HTML and Text are both rendered so clients
// without HTML support still see the content; either may be empty but at
// least one SHOULD be populated.
type Message struct {
	To      string // recipient email address
	Subject string
	HTML    string // HTML body (optional but recommended)
	Text    string // plaintext fallback (optional)
}
