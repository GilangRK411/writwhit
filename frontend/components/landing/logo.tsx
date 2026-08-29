"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { ROUTES } from "@/lib/router";

interface LogoProps {
  variant?: "full" | "icon";
  size?: "sm" | "md" | "lg";
  className?: string;
  onDark?: boolean;
}

const SIZE_MAP: Record<
  NonNullable<LogoProps["size"]>,
  { px: number; text: string; gap: string }
> = {
  sm: { px: 28, text: "text-lg", gap: "gap-1.5" },
  md: { px: 36, text: "text-xl", gap: "gap-2" },
  lg: { px: 56, text: "text-3xl", gap: "gap-3" },
};

const LOGO_SRC = "/icon/whirwhit.png";

export function Logo({
  variant = "full",
  size = "md",
  className,
  onDark = false,
}: LogoProps) {
  const s = SIZE_MAP[size];

  const icon = (
    <Image
      src={LOGO_SRC}
      alt="WritWhit logo"
      width={s.px}
      height={s.px}
      className="shrink-0 object-contain"
      priority
    />
  );

  if (variant === "icon") {
    return <span className={cn("inline-flex", className)}>{icon}</span>;
  }

  return (
    <a
      href={ROUTES.HOME}
      className={cn(
        "inline-flex items-center font-bold tracking-tight",
        s.gap,
        onDark ? "text-zinc-50" : "text-zinc-900 dark:text-zinc-50",
        s.text,
        className
      )}
      aria-label="WritWhit home"
    >
      {icon}
      <span>WritWhit</span>
    </a>
  );
}
