"use client";

import { useSyncExternalStore } from "react";
import { PublicNavbar } from "./public-navbar";
import { AuthNavbar } from "./auth-navbar";
import { useAuthStore } from "@/stores/auth-store";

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
  return false;
}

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
