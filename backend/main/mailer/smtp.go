// Package mailer — smtp.go implements Mailer over Go's net/smtp. This is the
// production implementation, wired when MAIL_ENABLED=true and SMTP credentials
// are present in config.
//
// TLS: when Port == 465 the connection is wrapped in tls.Dial (implicit TLS /
// SMTPS). For other ports (587 etc.) we use plain smtp.SendMail which handles
// STARTTLS upgrade when the server advertises it. This covers the two common
// SMTP setups without pulling in a third-party library.
package mailer

import (
	"crypto/tls"
	"fmt"
	"net"
	"net/smtp"
	"strconv"
	"strings"
)

// SMTPConfig holds the SMTP connection parameters.
type SMTPConfig struct {
	Host        string
	Port        int
	Username    string
	Password    string
	FromAddress string
	FromName    string 
	SkipTLS     bool
}

// smtpMailer is the production Mailer over net/smtp.
type smtpMailer struct {
	cfg SMTPConfig
}

// NewSMTP builds an SMTP-backed Mailer. Callers should check Enabled() after
// construction — but unlike the noop mailer, an SMTP mailer is always enabled
// once constructed (it was constructed because credentials were present).
func NewSMTP(cfg SMTPConfig) Mailer {
	return &smtpMailer{cfg: cfg}
}

// Enabled always returns true for the SMTP mailer.
func (m *smtpMailer) Enabled() bool { return m != nil && m.cfg.Host != "" }

// Send delivers msg via SMTP. For port 465 (SMTPS) it uses implicit TLS;
// for other ports it uses smtp.SendMail (which handles STARTTLS).
func (m *smtpMailer) Send(msg Message) error {
	if !m.Enabled() {
		return fmt.Errorf("mailer: SMTP not configured")
	}
	if msg.To == "" {
		return fmt.Errorf("mailer: empty recipient")
	}

	from := m.fromHeader()
	headers := m.buildHeaders(from, msg.To, msg.Subject)

	var sb strings.Builder
	for k, v := range headers {
		sb.WriteString(k)
		sb.WriteString(": ")
		sb.WriteString(v)
		sb.WriteString("\r\n")
	}
	sb.WriteString("\r\n")
	if msg.Text != "" {
		sb.WriteString(msg.Text)
	}
	if msg.HTML != "" {
		sb.WriteString(msg.HTML)
	}
	raw := []byte(sb.String())

	addr := net.JoinHostPort(m.cfg.Host, strconv.Itoa(m.cfg.Port))
	auth := smtp.PlainAuth("", m.cfg.Username, m.cfg.Password, m.cfg.Host)

	if m.cfg.Port == 465 {
		return m.sendImplicitTLS(addr, msg.To, raw, auth)
	}
	return smtp.SendMail(addr, auth, m.cfg.FromAddress, []string{msg.To}, raw)
}

// sendImplicitTLS dials a TLS connection on port 465, runs EHLO + AUTH, then
// sends the message.
func (m *smtpMailer) sendImplicitTLS(addr string, to string, raw []byte, auth smtp.Auth) error {
	conn, err := tls.Dial("tcp", addr, &tls.Config{ServerName: m.cfg.Host})
	if err != nil {
		return fmt.Errorf("mailer: tls dial %s: %w", addr, err)
	}
	defer conn.Close()

	c, err := smtp.NewClient(conn, m.cfg.Host)
	if err != nil {
		return fmt.Errorf("mailer: smtp client: %w", err)
	}
	defer c.Close()

	if err := c.Auth(auth); err != nil {
		return fmt.Errorf("mailer: smtp auth: %w", err)
	}
	if err := c.Mail(m.cfg.FromAddress); err != nil {
		return fmt.Errorf("mailer: smtp MAIL FROM: %w", err)
	}
	if err := c.Rcpt(to); err != nil {
		return fmt.Errorf("mailer: smtp RCPT TO: %w", err)
	}
	w, err := c.Data()
	if err != nil {
		return fmt.Errorf("mailer: smtp DATA: %w", err)
	}
	if _, err := w.Write(raw); err != nil {
		return fmt.Errorf("mailer: smtp write body: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("mailer: smtp close body: %w", err)
	}
	return c.Quit()
}

// fromHeader returns the RFC 5322 From header value, quoting the display name
// when present.
func (m *smtpMailer) fromHeader() string {
	if m.cfg.FromName != "" {
		return fmt.Sprintf("%s <%s>", m.cfg.FromName, m.cfg.FromAddress)
	}
	return m.cfg.FromAddress
}

// buildHeaders constructs the standard RFC 5322 headers.
func (m *smtpMailer) buildHeaders(from, to, subject string) map[string]string {
	return map[string]string{
		"From":         from,
		"To":           to,
		"Subject":      subject,
		"MIME-Version": "1.0",
		"Content-Type": "text/html; charset=UTF-8",
	}
}
