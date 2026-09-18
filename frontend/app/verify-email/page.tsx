"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogIn,
  ArrowLeft,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";
import { verifyEmail, getMe } from "@/lib/api/auth";
import { useAuthStore } from "@/stores/auth-store";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/types/api";

// ─── Status ────────────────────────────────────────────────────────────────
type VerifyStatus =
  | { kind: "loading" }
  | { kind: "success" }
  | { kind: "error"; message: string };

const REDIRECT_DELAY_MS = 2500;

// ─── Inner component (must be inside <Suspense> because it calls useSearchParams) ───
function VerifyEmailHandler() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();
  const firedRef = useRef<string | null>(null);
  const [status, setStatus] = useState<VerifyStatus>(
    token ? { kind: "loading" } : { kind: "error", message: "Token tidak valid." }
  );

  useEffect(() => {
    if (!token) {
      setStatus({ kind: "error", message: "Token tidak valid." });
      return;
    }
    if (firedRef.current === token) return;
    firedRef.current = token;

    (async () => {
      try {
        await verifyEmail(token);

        const isAuthed = useAuthStore.getState().isAuthenticated;
        const isHydrated = useAuthStore.persist.hasHydrated();

        if (isHydrated && isAuthed) {
          getMe()
            .then((freshUser) => {
              useAuthStore.setState({ user: freshUser });
              queryClient.invalidateQueries({ queryKey: ["user"] });
            })
            .catch((refreshErr) => {
              console.warn(
                "[verify-email] getMe refresh failed — local state may be stale",
                refreshErr
              );
            });
        }

        setStatus({ kind: "success" });

        const targetUrl = isAuthed ? "/users/setting" : "/login";
        window.setTimeout(() => {
          window.location.href = targetUrl;
        }, REDIRECT_DELAY_MS);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.code === 0
              ? "Server tidak dapat dijangkau. Coba lagi nanti."
              : err.message
            : err instanceof Error
              ? err.message
              : "Verifikasi gagal. Token mungkin sudah kadaluarsa atau tidak valid.";
        setStatus({ kind: "error", message });
      }
    })();
  }, [token, queryClient]);

  // ── Loading state ──
  if (status.kind === "loading") {
    return (
      <Card className="w-full max-w-md shadow-lg border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-2xl">Verifying email</CardTitle>
            <CardDescription className="text-base">
              Memverifikasi...
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </CardContent>
      </Card>
    );
  }

  // ── Success state ──
  if (status.kind === "success") {
    return (
      <Card className="w-full max-w-md shadow-lg border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-center">
              <div className="rounded-full bg-emerald-100 dark:bg-emerald-500/15 p-3">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <CardTitle className="text-2xl">Email terverifikasi</CardTitle>
            <CardDescription className="text-base">
              {isAuthenticated
                ? "Email kamu sudah aktif. Mengarahkan ke halaman Setting..."
                : "Email kamu sudah aktif. Mengarahkan ke halaman login..."}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button
            asChild
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            <a href={isAuthenticated ? "/users/setting" : "/login"}>
              {isAuthenticated ? "Buka Setting" : "Lanjut ke Login"}
            </a>
          </Button>
        </CardContent>
      </Card>
    );
  }

  // ── Error state ──
  return (
    <Card className="w-full max-w-md shadow-lg border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
      <CardHeader className="text-center space-y-4">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <div className="space-y-2">
          <div className="flex justify-center">
            <div className="rounded-full bg-rose-100 dark:bg-rose-500/15 p-3">
              <AlertCircle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
            </div>
          </div>
          <CardTitle className="text-2xl">Verifikasi gagal</CardTitle>
          <CardDescription className="text-base break-words">
            {status.message}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-2">
        {isAuthenticated ? (
          <Button asChild variant="outline">
            <a href="/users/setting">
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Setting
            </a>
          </Button>
        ) : (
          <Button asChild className="bg-orange-500 hover:bg-orange-600 text-white">
            <a href="/login">
              <LogIn className="h-4 w-4" />
              Lanjut ke Login
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Page (wraps handler in Suspense — required for useSearchParams) ──────
export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md shadow-lg border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <Logo size="md" />
            </div>
            <CardTitle className="text-2xl">Verifying email</CardTitle>
            <CardDescription>Memverifikasi...</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </CardContent>
        </Card>
      }
    >
      <VerifyEmailHandler />
    </Suspense>
  );
}
