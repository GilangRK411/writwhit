"use client";

import { useState, useEffect, useRef } from "react";
import { Loader2, MailCheck, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { sendVerificationEmail } from "@/lib/api/auth";
import { ApiError, type UserResponse } from "@/types/api";

// ─── EmailVerifyBlock (internal helper, not exported) ───────────────────────
const COOLDOWN_SECONDS = 60;

type VerifyState = "idle" | "sending" | "sent" | "error";

function EmailVerifyBlock({ email }: { email?: string }) {
  const [state, setState] = useState<VerifyState>("idle");
  const [countdown, setCountdown] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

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
            Cek email kamu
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

// ─── EmailSection (public, exported) ────────────────────────────────────────
export function EmailSection({ user }: { user?: UserResponse | null }) {
  const emailVerified = user?.email_verified === true;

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
          <span className="text-sm text-zinc-700 dark:text-zinc-300 break-all">
            {user?.email ?? "-"}
          </span>
        ) : (
          <EmailVerifyBlock email={user?.email} />
        )}
      </div>
    </div>
  );
}
