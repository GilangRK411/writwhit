"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { register as registerApi } from "@/lib/api/auth";
import { ApiError } from "@/types/api";

const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

function minAge13(): Date {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 13);
  return d;
}

const registerSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username can be at most 32 characters")
    .regex(
      USERNAME_RE,
      "Only letters, numbers, and underscores allowed"
    ),
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters"),
  display_name: z
    .string()
    .max(64, "Display name can be at most 64 characters")
    .optional()
    .or(z.literal("")),
  birth_date: z
    .string()
    .min(1, "Birth date is required")
    .refine((val) => {
      const dob = new Date(val);
      if (isNaN(dob.getTime())) return false;
      return dob <= minAge13();
    }, "You must be at least 13 years old"),
});

type RegisterValues = z.infer<typeof registerSchema>;

function passwordStrength(pwd: string): {
  label: string;
  color: string;
  width: string;
} {
  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score++;
  if (/\d/.test(pwd)) score++;
  if (/[^a-zA-Z0-9]/.test(pwd)) score++;

  if (score <= 1) return { label: "Weak", color: "bg-red-500", width: "w-1/3" };
  if (score <= 3) return { label: "Fair", color: "bg-orange-500", width: "w-2/3" };
  return { label: "Strong", color: "bg-emerald-500", width: "w-full" };
}

export function RegisterForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      email: "",
      password: "",
      display_name: "",
      birth_date: "",
    },
  });

  const password = form.watch("password");
  const strength = useMemo(
    () => passwordStrength(password || ""),
    [password]
  );

  async function onSubmit(values: RegisterValues) {
    setSubmitError(null);
    setSubmitting(true);
    try {
      await registerApi({
        username: values.username,
        email: values.email,
        password: values.password,
        display_name: values.display_name || undefined,
        birth_date: values.birth_date,
      });
      toast.success("Welcome to WritWhit! Your account is ready.");
      router.push("/");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable — try demo mode on the login page"
            : err.message
          : "Something went wrong. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
        {submitError && (
          <div className="rounded-lg border border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-500/10 px-3 py-2 text-sm text-orange-700 dark:text-orange-400">
            {submitError}
          </div>
        )}

        <FormField
          control={form.control}
          name="username"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Username</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  autoComplete="username"
                  placeholder="your_handle"
                  disabled={submitting}
                />
              </FormControl>
              <FormDescription>
                3–32 characters. Letters, numbers, underscores only.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  disabled={submitting}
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
                    autoComplete="new-password"
                    placeholder="••••••••"
                    disabled={submitting}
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
              {field.value && (
                <div className="flex items-center gap-2 mt-1">
                  <div className="h-1.5 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${strength.color} ${strength.width}`}
                    />
                  </div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {strength.label}
                  </span>
                </div>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="display_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Display name (optional)</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder="The name shown on your profile"
                  disabled={submitting}
                  maxLength={64}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="birth_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Birth date</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="date"
                  disabled={submitting}
                />
              </FormControl>
              <FormDescription>
                You must be at least 13 years old to sign up.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type="submit"
          disabled={submitting}
          className="bg-orange-500 hover:bg-orange-600 text-white w-full mt-2"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? "Creating your account…" : "Create account"}
        </Button>

        <p className="text-center text-sm text-zinc-500 dark:text-zinc-400 mt-2">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-orange-600 hover:text-orange-700 dark:text-orange-500 dark:hover:text-orange-400"
          >
            Sign in
          </Link>
        </p>
      </form>
    </Form>
  );
}
