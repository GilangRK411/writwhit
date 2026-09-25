"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2, Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { login } from "@/lib/api/auth";
import { ROUTES, navigateToHome } from "@/lib/router";
import { ApiError } from "@/types/api";

const loginSchema = z.object({
  email_or_username: z
    .string()
    .min(3, "Email or username must be at least 3 characters"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  remember: z.boolean().optional(),
});

type LoginValues = z.infer<typeof loginSchema>;

// ── Error banner variant ──
type ErrorVariant = "default" | "warning" | "danger" | "lockout";

interface LoginError {
  message: string;
  variant: ErrorVariant;
  countdown?: number;
  showVerifyLink?: boolean;
}

function parseLockoutSeconds(message: string): number {
  const secMatch = message.match(/(\d+)\s*second/i);
  if (secMatch) return parseInt(secMatch[1], 10);
  const minMatch = message.match(/(\d+)\s*minute/i);
  if (minMatch) return parseInt(minMatch[1], 10) * 60;
  return 30;
}

export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<LoginError | null>(null);
  const [countdown, setCountdown] = useState(0);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email_or_username: "", password: "", remember: true },
  });

  // ── Countdown timer for 429 rate-limit lockout ──
  const startCountdown = useCallback((seconds: number) => {
    setCountdown(seconds);
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          countdownRef.current = null;
          setLoginError(null);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  const isLocked = countdown > 0;

  async function onSubmit(values: LoginValues) {
    if (isLocked) return;
    setLoginError(null);
    setSubmitting(true);
    try {
      await login({
        email_or_username: values.email_or_username,
        password: values.password,
      });
      navigateToHome();
    } catch (err) {
      if (err instanceof ApiError) {
        const code = err.code;
        const msg = err.message;

        if (code === 0) {
          setLoginError({
            message: "Server tidak dapat dijangkau. Coba lagi nanti.",
            variant: "danger",
          });
        } else if (code === 401) {
          setLoginError({
            message: "Email/username atau password salah.",
            variant: "danger",
          });
        } else if (code === 403) {
          setLoginError({
            message: "Akun belum aktif. Cek email kamu untuk verifikasi.",
            variant: "warning",
            showVerifyLink: true,
          });
        } else if (code === 429) {
          const seconds = parseLockoutSeconds(msg);
          setLoginError({
            message: msg,
            variant: "lockout",
            countdown: seconds,
          });
          startCountdown(seconds);
        } else if (code === 500) {
          setLoginError({
            message: "Terjadi kesalahan, coba lagi.",
            variant: "danger",
          });
        } else {
          setLoginError({ message: msg, variant: "default" });
        }
      } else if (err instanceof Error) {
        setLoginError({
          message: err.message || "Terjadi kesalahan. Coba lagi.",
          variant: "danger",
        });
      } else {
        setLoginError({
          message: "Terjadi kesalahan. Coba lagi.",
          variant: "danger",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ── Error banner classes by variant ──
  const bannerClass: Record<ErrorVariant, string> = {
    default:
      "border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400",
    warning:
      "border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400",
    danger:
      "border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400",
    lockout:
      "border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400",
  };

  const formDisabled = submitting || isLocked;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
        {/* ── Error banner ── */}
        {loginError && (
          <div
            className={`rounded-lg border px-3 py-2 text-sm flex items-start gap-2 ${bannerClass[loginError.variant]}`}
          >
            {loginError.variant === "lockout" && countdown > 0 ? (
              <>
                <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Terlalu banyak percobaan. Coba lagi dalam{" "}
                  <strong className="tabular-nums">{countdown}s</strong>.
                </span>
              </>
            ) : (
              <span>{loginError.message}</span>
            )}
            {loginError.showVerifyLink && (
              <a
                href={ROUTES.VERIFY_EMAIL}
                className="ml-1 underline shrink-0 hover:opacity-80"
              >
                Verifikasi sekarang
              </a>
            )}
          </div>
        )}

        <FormField
          control={form.control}
          name="email_or_username"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email or username</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  autoComplete="username"
                  placeholder="you@example.com"
                  disabled={formDisabled}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <div className="relative">
                  <Input
                    {...field}
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    disabled={formDisabled}
                    className="pr-10"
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
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex items-center justify-between">
          <FormField
            control={form.control}
            name="remember"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center gap-2 space-y-0">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={formDisabled}
                  />
                </FormControl>
                <FormLabel className="text-sm text-zinc-600 dark:text-zinc-400 font-normal cursor-pointer">
                  Remember me
                </FormLabel>
              </FormItem>
            )}
          />
          <button
            type="button"
            disabled
            className="text-sm text-zinc-400 hover:text-zinc-500 cursor-not-allowed"
            title="Not implemented in Phase 1"
          >
            Forgot password?
          </button>
        </div>

        <Button
          type="submit"
          disabled={formDisabled}
          className="bg-orange-500 hover:bg-orange-600 text-white w-full"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting
            ? "Signing in…"
            : isLocked
            ? `Coba lagi dalam ${countdown}s`
            : "Sign in"}
        </Button>

        <p className="text-center text-sm text-zinc-500 dark:text-zinc-400 mt-2">
          Don&apos;t have an account?{" "}
          <a
            href={ROUTES.REGISTER}
            className="font-medium text-orange-600 hover:text-orange-700 dark:text-orange-500 dark:hover:text-orange-400"
          >
            Sign up
          </a>
        </p>
      </form>
    </Form>
  );
}
