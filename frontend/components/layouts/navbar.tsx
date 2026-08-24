"use client";

import { useSyncExternalStore } from "react";
import { PublicNavbar } from "./public-navbar";
import { AuthNavbar } from "./auth-navbar";
import { useAuthStore } from "@/stores/auth-store";

// Subscribe to the persisted auth store's hydration state via
// useSyncExternalStore — mirrors the pattern in src/app/page.tsx so the
// navbar renders without a hydration mismatch (SSR shows public navbar,
// client flips to auth navbar once persist rehydrates).
function subscribe(callback: () => void) {
  const unsub1 = useAuthStore.subscribe(callback);
  const unsub2 = useAuthStore.persist.onFinishHydration?.(callback);
  return () => {
    unsub1();
    unsub2?.();
  };
}
function getHydrated() {
  return useAuthStore.persist.hasHydrated();
}
function getServerHydrated() {
  return false; // SSR: assume not yet hydrated.
}

/**
 * Conditional Navbar — switches between PublicNavbar (logged out / pre-hydration)
 * and AuthNavbar (logged in) based on the persisted auth store state.
 *
 * Drop this on any page that needs the navbar. The root layout already handles
 * the sticky footer, so don't add another footer here.
 */
export function Navbar() {
  const hydrated = useSyncExternalStore(
    subscribe,
    getHydrated,
    getServerHydrated
  );
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!hydrated) return <PublicNavbar />;
  return isAuthenticated ? <AuthNavbar /> : <PublicNavbar />;
}
