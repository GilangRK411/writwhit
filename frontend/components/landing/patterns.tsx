"use client";

import { cn } from "@/lib/utils";

interface PatternProps {
  /** Tailwind classes for color/opacity. Default colors render at low opacity. */
  className?: string;
  /** Override dot/line size in px. Defaults to 16 (dots) / 28 (grid). */
  size?: number;
}

/**
 * Full-bleed SVG dot-grid pattern. Renders as an absolutely-positioned layer
 * that fills its (relative) parent. Color comes from `currentColor`, so pass a
 * text color via className (e.g. `text-orange-200/40`).
 */
export function DotGridPattern({ className, size = 16 }: PatternProps) {
  return (
    <svg
      aria-hidden="true"
      className={cn("absolute inset-0 -z-10 h-full w-full text-current", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern
          id="dot-grid-pattern"
          width={size}
          height={size}
          patternUnits="userSpaceOnUse"
        >
          <circle cx={size / 2} cy={size / 2} r={1.1} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#dot-grid-pattern)" />
    </svg>
  );
}

/**
 * Full-bleed SVG grid-line pattern. Renders as an absolutely-positioned layer
 * that fills its (relative) parent. Color comes from `currentColor`.
 */
export function GridPattern({ className, size = 28 }: PatternProps) {
  return (
    <svg
      aria-hidden="true"
      className={cn("absolute inset-0 -z-10 h-full w-full text-current", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern
          id="grid-line-pattern"
          width={size}
          height={size}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${size} 0 L 0 0 0 ${size}`}
            fill="none"
            stroke="currentColor"
            strokeWidth={0.5}
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid-line-pattern)" />
    </svg>
  );
}
