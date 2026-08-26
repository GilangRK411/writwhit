"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

// Subscribe to a no-op external store purely to detect client mount
// without using setState-in-effect (which is flagged by react-hooks lint).
const emptySubscribe = () => () => {};
function getMounted() {
  return typeof window !== "undefined";
}
function getServerSnapshot() {
  return false;
}

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(emptySubscribe, getMounted, getServerSnapshot);

  // Use the same button structure in both server + client renders to avoid
  // hydration mismatches. Only the onClick handler + icon differ — but
  // those are applied identically on both sides (server renders the
  // "not-mounted" fallback icon + no onClick; client hydrates with the
  // same until mounted=true flips to the real icon).
  //
  // The `disabled` prop is explicitly set to a boolean (true when not
  // mounted, false when mounted) so the attribute is consistent between
  // server SSR and client hydration.
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={mounted ? (isDark ? "Switch to light mode" : "Switch to dark mode") : "Toggle theme"}
      title={mounted ? (isDark ? "Switch to light mode" : "Switch to dark mode") : undefined}
      disabled={!mounted}
      onClick={mounted ? () => setTheme(isDark ? "light" : "dark") : undefined}
    >
      {/* Render Sun icon as the initial SSR placeholder — when mounted and
          dark mode is active, switch to Moon. This keeps the SSR HTML
          stable (Sun icon) until the client knows the real theme. */}
      {mounted && isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
    </Button>
  );
}
