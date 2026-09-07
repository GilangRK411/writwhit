// Package mailer — templates.go renders the HTML + plaintext bodies for the
// verification + password-reset emails. Templates are inline (no external file
// dependency) so the binary stays self-contained.
//
// Link format: {AppBaseURL}/{path}?token={plaintext}
//   - email verify:  {AppBaseURL}/verify-email?token=...
//   - password reset: {AppBaseURL}/reset-password?token=...
//
// The token is URL-safe (base64url). Templates use a minimal inline CSS so the
// emails render consistently across clients (Gmail strips <style> tags, so
// inline styles are the portable choice).
package mailer

import (
	"fmt"
	"strings"
)

// VerifyEmailData holds the values injected into the verify-email template.
type VerifyEmailData struct {
	DisplayName string
	Link        string
	TTLHours    int  
}

// ResetPasswordData holds the values injected into the reset-password template.
type ResetPasswordData struct {
	DisplayName string
	Link        string
	TTLMinutes  int
}

// RenderVerifyEmail returns the (html, text) bodies for the email-verification
// email.
func RenderVerifyEmail(data VerifyEmailData) (html, text string) {
	displayName := data.DisplayName
	if displayName == "" {
		displayName = "there"
	}
	subject := "Verify your email address"

	html = fmt.Sprintf(`<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1a1a1a;">
<h1 style="font-size:20px;margin:0 0 16px;">Hi %s,</h1>
<p style="margin:0 0 16px;line-height:1.6;">Please confirm your email address to enable password recovery on your writwhit account. Click the button below to verify:</p>
<p style="margin:24px 0;text-align:center;">
  <a href="%s" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;">Verify email</a>
</p>
<p style="margin:0 0 8px;line-height:1.6;">Or copy this link into your browser:</p>
<p style="margin:0 0 16px;"><a href="%s" style="color:#2563eb;word-break:break-all;">%s</a></p>
<p style="margin:0 0 8px;line-height:1.6;color:#6b7280;font-size:13px;">This link expires in %d hours. If you did not request this, you can safely ignore this email.</p>
<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
<p style="margin:0;color:#9ca3af;font-size:12px;">writwhit &mdash; please do not reply to this email.</p>
</div>`,
		escapeHTML(displayName),
		escapeHTML(data.Link),
		escapeHTML(data.Link), escapeHTML(data.Link),
		data.TTLHours,
	)

	text = fmt.Sprintf(`Hi %s,

Please confirm your email address to enable password recovery on your writwhit account. Open the link below in your browser:

%s

This link expires in %d hours. If you did not request this, you can safely ignore this email.

— writwhit
`,
		displayName,
		data.Link,
		data.TTLHours,
	)

	_ = subject
	return html, text
}

// RenderResetPassword returns the (html, text) bodies for the password-reset email.
func RenderResetPassword(data ResetPasswordData) (html, text string) {
	displayName := data.DisplayName
	if displayName == "" {
		displayName = "there"
	}

	html = fmt.Sprintf(`<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1a1a1a;">
<h1 style="font-size:20px;margin:0 0 16px;">Hi %s,</h1>
<p style="margin:0 0 16px;line-height:1.6;">We received a request to reset your writwhit password. Click the button below to choose a new password:</p>
<p style="margin:24px 0;text-align:center;">
  <a href="%s" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;">Reset password</a>
</p>
<p style="margin:0 0 8px;line-height:1.6;">Or copy this link into your browser:</p>
<p style="margin:0 0 16px;"><a href="%s" style="color:#2563eb;word-break:break-all;">%s</a></p>
<p style="margin:0 0 8px;line-height:1.6;color:#6b7280;font-size:13px;">This link expires in %d minutes. If you did not request a password reset, please ignore this email — your password will not be changed.</p>
<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
<p style="margin:0;color:#9ca3af;font-size:12px;">writwhit &mdash; please do not reply to this email.</p>
</div>`,
		escapeHTML(displayName),
		escapeHTML(data.Link),
		escapeHTML(data.Link), escapeHTML(data.Link),
		data.TTLMinutes,
	)

	text = fmt.Sprintf(`Hi %s,

We received a request to reset your writwhit password. Open the link below to choose a new password:

%s

This link expires in %d minutes. If you did not request a password reset, please ignore this email — your password will not be changed.

— writwhit
`,
		displayName,
		data.Link,
		data.TTLMinutes,
	)

	return html, text
}

// escapeHTML replaces the 5 significant HTML characters with their entity
// equivalents to prevent injection in the rendered template (the token +
// display name come from user input, so they MUST be escaped).
func escapeHTML(s string) string {
	r := strings.NewReplacer(
		`&`, `&amp;`,
		`<`, `&lt;`,
		`>`, `&gt;`,
		`"`, `&quot;`,
		`'`, `&#39;`,
	)
	return r.Replace(s)
}
