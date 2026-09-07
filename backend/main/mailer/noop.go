// Package mailer — noop.go implements Mailer as a no-op. It logs the would-be
// email to stdout (and optionally to a file) so developers can run the backend
// without an SMTP server and still see the verification / reset links.
//
// Wired when MAIL_ENABLED is false or empty (the default). The dev experience:
// register → check stdout → click the link → verify. No SMTP needed.
package mailer

import (
	"fmt"
	"os"
	"sync"
	"time"
)

// NoopConfig governs the noop mailer's output.
type NoopConfig struct {
	// OutDir, when non-empty, writes each email to a file under this
	// directory (one file per send, named <timestamp>-<to>.eml) so a
	// developer can open the rendered HTML in a browser. When empty, the
	// email is logged to stdout only.
	OutDir string
}

// noopMailer is the dev / test Mailer that never actually sends email.
type noopMailer struct {
	cfg NoopConfig
	mu  sync.Mutex
}

// NewNoop builds a no-op Mailer. It is always "enabled" so the user service
// dispatches emails (which get logged / written to files) — this lets a
// developer exercise the full flow without SMTP. Callers that want to
// fully disable email dispatch should pass a nil *Mailer to the service.
func NewNoop(cfg NoopConfig) Mailer {
	return &noopMailer{cfg: cfg}
}

// Enabled returns true so dev flows still log the email content + link.
func (m *noopMailer) Enabled() bool { return m != nil }

// Send logs the message to stdout and optionally writes it to a file.
func (m *noopMailer) Send(msg Message) error {
	if m == nil {
		return nil
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	fmt.Printf("\n========== EMAIL ==========\n")
	fmt.Printf("To:      %s\n", msg.To)
	fmt.Printf("Subject: %s\n", msg.Subject)
	fmt.Printf("Date:    %s\n", time.Now().UTC().Format(time.RFC3339))
	if msg.Text != "" {
		fmt.Printf("--- text ---\n%s\n", msg.Text)
	}
	if msg.HTML != "" {
		fmt.Printf("--- html ---\n%s\n", msg.HTML)
	}
	fmt.Printf("===========================\n\n")

	if m.cfg.OutDir != "" {
		if err := m.writeToFile(msg); err != nil {
			fmt.Fprintf(os.Stderr, "noop mailer: write file failed: %v\n", err)
		}
	}
	return nil
}

// writeToFile writes the message to <OutDir>/<timestamp>-<sanitized-to>.eml.
func (m *noopMailer) writeToFile(msg Message) error {
	if err := os.MkdirAll(m.cfg.OutDir, 0o755); err != nil {
		return err
	}
	name := fmt.Sprintf("%s-%s.eml",
		time.Now().UTC().Format("20060102-150405"),
		sanitizeFilename(msg.To),
	)
	path := m.cfg.OutDir + "/" + name
	content := fmt.Sprintf("From: writwhit <no-reply@writwhit.local>\r\nTo: %s\r\nSubject: %s\r\nDate: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n%s",
		msg.To, msg.Subject, time.Now().UTC().Format(time.RFC1123Z), msg.HTML)
	return os.WriteFile(path, []byte(content), 0o644)
}

// sanitizeFilename strips characters unsafe for filenames from an email addr.
func sanitizeFilename(s string) string {
	out := make([]byte, 0, len(s))
	for i := 0; i < len(s); i++ {
		c := s[i]
		if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_' {
			out = append(out, c)
		} else {
			out = append(out, '-')
		}
	}
	return string(out)
}
