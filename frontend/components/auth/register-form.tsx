"use client";

import { useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { ROUTES, navigateToHome } from "@/lib/router";
import { ApiError } from "@/types/api";
import { MONTHS } from "@/components/common/list-month";
import { DAYS } from "@/components/common/list-day";
import { YEARS } from "@/components/common/list-year";

// ─── Validation logic ─────────────────────────────────────────────────────
const USERNAME_RE = /^[a-z0-9_]+$/;

function passwordStrength(pwd: string): {
  label: string;
  color: string;
  width: string;
} {
  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[a-zA-Z]/.test(pwd)) score++;
  if (/\d/.test(pwd)) score++;
  if (/[^a-zA-Z0-9\s]/.test(pwd)) score++;

  if (score <= 1) return { label: "Weak", color: "bg-red-500", width: "w-1/3" };
  if (score <= 3) return { label: "Fair", color: "bg-orange-500", width: "w-2/3" };
  return { label: "Strong", color: "bg-emerald-500", width: "w-full" };
}

function minAge13Date(): Date {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 13);
  return d;
}

// ─── Schema ───────────────────────────────────────────────────────────────
const registerSchema = z
  .object({
    username: z
      .string()
      .min(3, "Username must be at least 3 characters")
      .max(32, "Username can be at most 32 characters")
      .regex(
        USERNAME_RE,
        "Only lowercase letters, numbers, and underscores allowed (no capitals, spaces, or symbols)"
      ),
    display_name: z
      .string()
      .max(64, "Display name can be at most 64 characters")
      .optional()
      .or(z.literal("")),
    email: z
      .string()
      .min(1, "Email is required")
      .email("Please enter a valid email"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters"),
    confirm_password: z
      .string()
      .min(1, "Please confirm your password"),
    birth_month: z.string().min(1, "Month is required"),
    birth_day: z.string().min(1, "Day is required"),
    birth_year: z.string().min(1, "Year is required"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  })
  .refine(
    (data) => {
      const m = parseInt(data.birth_month, 10);
      const d = parseInt(data.birth_day, 10);
      const y = parseInt(data.birth_year, 10);
      if (Number.isNaN(m) || Number.isNaN(d) || Number.isNaN(y)) return false;
      const dob = new Date(y, m - 1, d);
      return (
        dob.getFullYear() === y &&
        dob.getMonth() === m - 1 &&
        dob.getDate() === d
      );
    },
    { message: "Please enter a valid birth date", path: ["birth_year"] }
  )
  .refine(
    (data) => {
      const m = parseInt(data.birth_month, 10);
      const d = parseInt(data.birth_day, 10);
      const y = parseInt(data.birth_year, 10);
      if (Number.isNaN(m) || Number.isNaN(d) || Number.isNaN(y)) return false;
      const dob = new Date(y, m - 1, d);
      return dob <= minAge13Date();
    },
    { message: "You must be at least 13 years old", path: ["birth_year"] }
  );

type RegisterValues = z.infer<typeof registerSchema>;

// ─── Component ───────────────────────────────────────────────────────────
export function RegisterForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUsernameFocused, setIsUsernameFocused] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      display_name: "",
      email: "",
      password: "",
      confirm_password: "",
      birth_month: "",
      birth_day: "",
      birth_year: "",
    },
  });

  const password = form.watch("password");
  const strength = useMemo(
    () => passwordStrength(password || ""),
    [password]
  );

  const birthDateError = form.formState.errors.birth_year?.message;

  async function onSubmit(values: RegisterValues) {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const m = values.birth_month.padStart(2, "0");
      const d = values.birth_day.padStart(2, "0");
      const y = values.birth_year;
      const birth_date = `${y}-${m}-${d}T00:00:00Z`;

      await registerApi({
        username: values.username,
        email: values.email,
        password: values.password,
        display_name: values.display_name || undefined,
        birth_date,
      });
      toast.success("Welcome to WritWhit! Your account is ready.");
      navigateToHome();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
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

        {/* 1. Username — lowercase + underscore only */}
        <FormField
          control={form.control}
          name="username"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Username</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  onChange={(e) => {
                    const sanitized = e.target.value.replace(
                      /[^a-z0-9_]/g,
                      ""
                    );
                    field.onChange(sanitized);
                  }}
                  onFocus={() => setIsUsernameFocused(true)}
                  onBlur={() => {
                    field.onBlur();
                    setIsUsernameFocused(false);
                  }}
                  autoComplete="username"
                  placeholder="your_handle"
                  disabled={submitting}
                  maxLength={32}
                />
              </FormControl>
              {/* Inline helper text. */}
              {isUsernameFocused && (
                <p className="text-sm text-muted-foreground">
                  Recommended 3–32 characters. Lowercase letters, numbers, and
                  underscores only.
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        {/* 2. Display name (optional) — moved below username */}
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

        {/* 3. Email */}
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

        {/* 4. Password — strict validation: 8+ chars + letter + digit + symbol (no spaces) */}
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
                    onChange={(e) => {
                      const sanitized = e.target.value.replace(/\s/g, "");
                      field.onChange(sanitized);
                    }}
                    onFocus={() => setIsPasswordFocused(true)}
                    onBlur={() => {
                      field.onBlur();
                      setIsPasswordFocused(false);
                    }}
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
              {/* Strength bar + suggestion. */}
              {isPasswordFocused && (
                <div className="flex flex-col gap-1.5 mt-2">
                  {field.value && (
                    <>
                      <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${strength.color} ${strength.width}`}
                        />
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {strength.label}
                      </span>
                    </>
                  )}
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    For a stronger password, use a combination of letters,
                    numbers, and symbols.
                  </p>
                </div>
              )}
              {/* Min-8 error. */}
              {!isPasswordFocused &&
                field.value &&
                field.value.length < 8 && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-2">
                    Password must be at least 8 characters.
                  </p>
                )}
              <FormMessage />
            </FormItem>
          )}
        />

        {/* 5. Confirm password — must match password */}
        <FormField
          control={form.control}
          name="confirm_password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm password</FormLabel>
              <FormControl>
                <div className="relative">
                  <Input
                    {...field}
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    disabled={submitting}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? (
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

        {/* 6. Birth date — 3 box-shaped dropdowns (Month / Day / Year) in a row */}
        <div className="flex flex-col gap-2">
          <FormLabel>Birth date</FormLabel>
          <div className="flex gap-3">
            {/* Month */}
            <FormField
              control={form.control}
              name="birth_month"
              render={({ field }) => (
                <FormItem className="flex-1 min-w-0">
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={submitting}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Month" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {MONTHS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />

            {/* Day */}
            <FormField
              control={form.control}
              name="birth_day"
              render={({ field }) => (
                <FormItem className="w-20 shrink-0">
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={submitting}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Day" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {DAYS.map((d) => (
                        <SelectItem key={d.value} value={d.value}>
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />

            {/* Year */}
            <FormField
              control={form.control}
              name="birth_year"
              render={({ field }) => (
                <FormItem className="w-28 shrink-0">
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={submitting}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Year" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {YEARS.map((y) => (
                        <SelectItem key={y.value} value={y.value}>
                          {y.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
          </div>

          <FormDescription>
            You must be at least 13 years old to sign up.
          </FormDescription>

          {/* Single shared error message for the whole date. */}
          {birthDateError && (
            <p className="text-[0.8rem] font-medium text-destructive">
              {birthDateError}
            </p>
          )}
        </div>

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
          <a
            href={ROUTES.LOGIN}
            className="font-medium text-orange-600 hover:text-orange-700 dark:text-orange-500 dark:hover:text-orange-400"
          >
            Sign in
          </a>
        </p>
      </form>
    </Form>
  );
}
