"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  variant?: "full" | "icon";
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Force light text color (for dark backgrounds like the footer). */
  onDark?: boolean;
}

const SIZE_MAP: Record<NonNullable<LogoProps["size"]>, { box: string; text: string; letter: string }> = {
  sm: { box: "h-7 w-7 rounded-lg", text: "text-lg", letter: "text-sm" },
  md: { box: "h-9 w-9 rounded-xl", text: "text-xl", letter: "text-base" },
  lg: { box: "h-14 w-14 rounded-2xl", text: "text-3xl", letter: "text-2xl" },
};

export function Logo({
  variant = "full",
  size = "md",
  className,
  onDark = false,
}: LogoProps) {
  const s = SIZE_MAP[size];

  const icon = (
    <div
      className={cn(
        "flex items-center justify-center bg-orange-500 text-white font-bold shadow-sm shrink-0",
        s.box,
        s.letter
      )}
      aria-hidden="true"
    >
      W
    </div>
  );

  if (variant === "icon") {
    return <span className={cn("inline-flex", className)}>{icon}</span>;
  }

  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 font-bold tracking-tight",
        onDark ? "text-zinc-50" : "text-zinc-900 dark:text-zinc-50",
        s.text,
        className
      )}
      aria-label="WritWhit home"
    >
      {icon}
      <span>WritWhit</span>
    </Link>
  );
}
