// Package dto — verification.go defines request/response DTOs for the
// email-verification + password-reset flows.
package dto

// SendVerificationRequest is the body of POST /auth/send-verification. The
// body is empty — the user is identified by the access token. Defined for
// future extensibility (e.g. a "resend" boolean to force a new email even
// when one is pending).
type SendVerificationRequest struct{}

// VerifyEmailRequest is the body of POST /auth/verify-email. The token is the
// plaintext value from the email link (a base64url-encoded random string).
type VerifyEmailRequest struct {
	Token string `json:"token" binding:"required"`
}

// ForgotPasswordRequest is the body of POST /auth/forgot-password. The email
// identifies the account whose password the user wants to reset.
type ForgotPasswordRequest struct {
	Email string `json:"email" binding:"required,email"`
}

// ResetPasswordRequest is the body of POST /auth/reset-password. The token is
// the plaintext value from the reset email link; NewPassword is the desired
// new password (validated for strength — min 8, max 128 chars).
type ResetPasswordRequest struct {
	Token       string `json:"token"        binding:"required"`
	NewPassword string `json:"new_password" binding:"required,min=8,max=128"`
}

// VerifyEmailResponse is returned by POST /auth/verify-email on success.
type VerifyEmailResponse struct {
	Verified bool `json:"verified"`
}

// ForgotPasswordResponse is returned by POST /auth/forgot-password. The same
// response is returned whether or not the email exists — anti-enumeration.
type ForgotPasswordResponse struct {
	Sent bool `json:"sent"`
	Message string `json:"message"`
}

// ResetPasswordResponse is returned by POST /auth/reset-password on success.
type ResetPasswordResponse struct {
	Reset bool `json:"reset"`
}
