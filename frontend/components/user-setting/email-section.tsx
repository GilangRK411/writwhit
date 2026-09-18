"use client";

import { useState, useEffect, useRef } from "react";
import { Loader2, MailCheck, AlertCircle, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  sendVerificationEmail,
  changeEmail,
  type ChangeEmailPayload,
} from "@/lib/api/auth";
import { useAuthStore } from "@/stores/auth-store";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, type UserResponse } from "@/types/api";

// ─── EmailVerifyBlock (internal helper, not exported) ───────────────────────
const COOLDOWN_SECONDS = 60;

type VerifyState = "idle" | "sending" | "sent" | "error";

function EmailVerifyBlock({
  email,
  startAsSent = false,
}: {
  email?: string;
  startAsSent?: boolean;
}) {
  const [state, setState] = useState<VerifyState>(
    startAsSent ? "sent" : "idle"
  );
  const [countdown, setCountdown] = useState<number>(
    startAsSent ? COOLDOWN_SECONDS : 0
  );
  const [errorMsg, setErrorMsg] = useState<string>("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function startCountdown() {
    setCountdown(COOLDOWN_SECONDS);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          timerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  useEffect(() => {
    if (startAsSent) startCountdown();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  async function handleSend() {
    setState("sending");
    setErrorMsg("");
    try {
      await sendVerificationEmail();
      setState("sent");
      startCountdown();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal mengirim email verifikasi.";
      setErrorMsg(msg);
      setState("error");
      toast.error(msg);
    }
  }

  // ── idle: trigger button ──
  if (state === "idle") {
    return (
      <button
        type="button"
        onClick={handleSend}
        className="text-sm font-medium text-orange-600 dark:text-orange-400 hover:underline"
      >
        Verify email now
      </button>
    );
  }

  // ── sending: spinner ──
  if (state === "sending") {
    return (
      <span className="text-sm text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Mengirim...
      </span>
    );
  }

  // ── error: message + retry ──
  if (state === "error") {
    return (
      <div className="flex flex-col items-end gap-1">
        <span className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5" />
          {errorMsg}
        </span>
        <button
          type="button"
          onClick={handleSend}
          className="text-sm font-medium text-orange-600 dark:text-orange-400 hover:underline"
        >
          Try again
        </button>
      </div>
    );
  }

  // ── sent: success message + cooldown / resend ──
  const onCooldown = countdown > 0;
  return (
    <div className="flex flex-col items-end gap-2 max-w-xs">
      <div className="flex items-start gap-2 text-left">
        <MailCheck className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {startAsSent ? "Cek email baru kamu" : "Cek email kamu"}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Kami sudah kirim link verifikasi ke{" "}
            <span className="font-medium text-zinc-700 dark:text-zinc-300 break-all">
              {email || "email-user"}
            </span>
            . Klik link di email tersebut untuk mengaktifkan akun.
          </span>
        </div>
      </div>
      {onCooldown ? (
        <span className="text-xs text-zinc-400 dark:text-zinc-500">
          Kirim ulang dalam {countdown}s...
        </span>
      ) : (
        <button
          type="button"
          onClick={handleSend}
          className="text-sm font-medium text-orange-600 dark:text-orange-400 hover:underline"
        >
          Kirim ulang email
        </button>
      )}
    </div>
  );
}

// ─── ChangeEmailDialog (internal, inlined for compactness) ──────────────────
function ChangeEmailDialog({
  currentEmail,
  onChanged,
}: {
  currentEmail?: string;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  function resetForm() {
    setCurrentPassword("");
    setNewEmail("");
    setConfirmEmail("");
    setError(null);
    setShowPassword(false);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) resetForm();
  }

  function validate(): string | null {
    if (!currentPassword.trim()) return "Current password is required.";
    if (!newEmail.trim()) return "New email is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return "Please enter a valid email address.";
    }
    if (newEmail !== confirmEmail) return "Emails do not match.";
    if (currentEmail && newEmail.toLowerCase() === currentEmail.toLowerCase()) {
      return "New email must be different from your current email.";
    }
    return null;
  }

  async function handleSubmit() {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload: ChangeEmailPayload = {
        current_password: currentPassword,
        new_email: newEmail.trim(),
        confirm_email: confirmEmail.trim(),
      };
      const freshUser = await changeEmail(payload);
      useAuthStore.setState({ user: freshUser });
      queryClient.invalidateQueries({ queryKey: ["user"] });
      await sendVerificationEmail();
      setOpen(false);
      resetForm();
      onChanged();

      toast.success("Email changed. Verification link sent to your new email.");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau. Coba lagi nanti."
            : err.message
          : "Failed to change email. Please try again.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="text-sm text-zinc-700 dark:text-zinc-300 hover:underline break-all text-right"
          title="Change email"
        >
          {currentEmail || "-"}
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change email</DialogTitle>
          <DialogDescription>
            Enter your current password and the new email address you want to
            use. We&apos;ll send a verification link to the new email.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          {/* Current password */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-email-current-password">
              Current password
            </Label>
            <div className="relative">
              <Input
                id="change-email-current-password"
                type={showPassword ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                disabled={submitting}
                className="pr-10"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* New email */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-email-new">New email</Label>
            <Input
              id="change-email-new"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new@example.com"
              disabled={submitting}
              autoComplete="email"
            />
          </div>

          {/* Confirm email */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-email-confirm">Confirm new email</Label>
            <Input
              id="change-email-confirm"
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder="new@example.com"
              disabled={submitting}
              autoComplete="email"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Changing..." : "Change email"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── EmailSection (public, exported) ────────────────────────────────────────
export function EmailSection({ user }: { user?: UserResponse | null }) {
  const emailVerified = user?.email_verified === true;
  const [justChangedEmail, setJustChangedEmail] = useState(false);

  return (
    <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-zinc-200 dark:border-zinc-800">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
          Email Address
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Edit the email address you use to sign in.
        </p>
      </div>
      <div className="shrink-0 self-center">
        {emailVerified ? (
          <ChangeEmailDialog
            currentEmail={user?.email}
            onChanged={() => setJustChangedEmail(true)}
          />
        ) : (
          <EmailVerifyBlock
            email={user?.email}
            startAsSent={justChangedEmail}
          />
        )}
      </div>
    </div>
  );
}
