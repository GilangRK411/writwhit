"use client";

import { useState } from "react";
import { Loader2, Eye, EyeOff, AlertCircle, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  changePassword,
  clearLocalAuthState,
  type ChangePasswordPayload,
} from "@/lib/api/auth";
import { useAuthStore } from "@/stores/auth-store";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/types/api";

// ─── ChangePasswordDialog (internal) ────────────────────────────────────────
const REDIRECT_DELAY_MS = 1500;

function ChangePasswordDialog({ emailVerified }: { emailVerified: boolean }) {
  const [open, setOpen] = useState(false);
  const [verifyFirstOpen, setVerifyFirstOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  function resetForm() {
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
    setShowOld(false);
    setShowNew(false);
    setShowConfirm(false);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next && !submitting) resetForm();
  }

  function handleTriggerClick() {
    if (emailVerified) {
      setOpen(true);
    } else {
      setVerifyFirstOpen(true);
    }
  }

  function validate(): string | null {
    if (!oldPassword) return "Kata sandi saat ini wajib diisi.";
    if (!newPassword) return "Kata sandi baru wajib diisi.";
    if (newPassword.length < 8) {
      return "Kata sandi baru minimal 8 karakter.";
    }
    if (oldPassword === newPassword) {
      return "Kata sandi baru tidak boleh sama dengan kata sandi lama.";
    }
    if (!confirmPassword) {
      return "Konfirmasi kata sandi baru wajib diisi.";
    }
    if (newPassword !== confirmPassword) {
      return "Konfirmasi kata sandi tidak cocok dengan kata sandi baru.";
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
      const payload: ChangePasswordPayload = {
        old_password: oldPassword,
        new_password: newPassword,
      };
      await changePassword(payload);

      clearLocalAuthState();

      queryClient.clear();

      toast.success("Kata sandi berhasil diganti. Silakan login kembali.");

      setOpen(false);
      window.setTimeout(() => {
        window.location.href = "/login";
      }, REDIRECT_DELAY_MS);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau. Coba lagi nanti."
            : err.message
          : "Gagal mengganti kata sandi. Silakan coba lagi.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* Trigger button. */}
      <button
        type="button"
        onClick={handleTriggerClick}
        className="text-sm font-medium text-orange-600 dark:text-orange-400 flex items-center gap-1.5 hover:underline"
      >
        Ganti kata sandi
        <ChevronRight className="h-4 w-4" />
      </button>

    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ganti kata sandi</DialogTitle>
          <DialogDescription>
            Masukkan kata sandi saat ini, kata sandi baru, dan konfirmasi
            kata sandi baru. Setelah berhasil, kamu akan dialihkan ke
            halaman login.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          {/* Old password */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-pwd-old">Kata sandi saat ini</Label>
            <div className="relative">
              <Input
                id="change-pwd-old"
                type={showOld ? "text" : "password"}
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="••••••••"
                disabled={submitting}
                className="pr-10"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowOld((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                aria-label={showOld ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showOld ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* New password */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-pwd-new">Kata sandi baru</Label>
            <div className="relative">
              <Input
                id="change-pwd-new"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                disabled={submitting}
                className="pr-10"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                aria-label={showNew ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showNew ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Minimal 8 karakter.
            </p>
          </div>

          {/* Confirm new password */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="change-pwd-confirm">Konfirmasi kata sandi baru</Label>
            <div className="relative">
              <Input
                id="change-pwd-confirm"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                disabled={submitting}
                className="pr-10"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                aria-label={showConfirm ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showConfirm ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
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
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Mengganti..." : "Ganti kata sandi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Verify-first dialog. */}
    <Dialog open={verifyFirstOpen} onOpenChange={setVerifyFirstOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-orange-500 shrink-0" />
            Verifikasi email terlebih dahulu
          </DialogTitle>
          <DialogDescription>
            Kamu perlu memverifikasi email sebelum dapat mengganti kata
            sandi. Silakan verifikasi email kamu di bagian Email Address
            di atas.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={() => setVerifyFirstOpen(false)}>
            Mengerti
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

// ─── PasswordSection (public, exported) ──────────────────────────────────────
export function PasswordSection() {
  const user = useAuthStore((s) => s.user);
  const emailVerified = user?.email_verified === true;

  return (
    <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-zinc-200 dark:border-zinc-800">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
          Password
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Edit your password.
        </p>
      </div>
      <div className="shrink-0 self-center">
        <ChangePasswordDialog emailVerified={emailVerified} />
      </div>
    </div>
  );
}
