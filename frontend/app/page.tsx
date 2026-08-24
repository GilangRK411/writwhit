"use client";

import { useSyncExternalStore } from "react";
import { PublicNavbar } from "@/components/layouts/public-navbar";
import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { HowItWorks } from "@/components/landing/how-it-works";
import { FeaturedBooks } from "@/components/landing/featured-books";
import { CTA } from "@/components/landing/cta";
import { AuthNavbar } from "@/components/layouts/auth-navbar";
import { BookFeed } from "@/components/book/book-feed";
import { useAuthStore } from "@/stores/auth-store";

// Subscribe to the persisted auth store's hydration state via
// useSyncExternalStore — avoids setState-in-effect (lint rule).
// SSR snapshot returns true so first paint matches what we'll
// see once hydrated on the client (initially false in the auth
// store before persist rehydrates; we want to show the public
// landing page on SSR + first client render, then flip to auth
// feed once we know the user is logged in).
function subscribe(callback: () => void) {
  // zustand persist exposes an onFinishHydration callback; we
  // also subscribe to the store itself so any later auth change
  // re-renders this component.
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
  return false; // SSR: assume not yet hydrated (matches store init).
}

export default function Home() {
  const hydrated = useSyncExternalStore(
    subscribe,
    getHydrated,
    getServerHydrated
  );
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!hydrated) {
    // Neutral shell while persist rehydrates — prevents a flash
    // of the wrong (non-auth) page on reload.
    return (
      <>
        <PublicNavbar />
        <main className="flex-1">
          <div className="h-96" aria-hidden />
        </main>
      </>
    );
  }

  if (isAuthenticated) {
    return (
      <>
        <AuthNavbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          <BookFeed />
        </main>
      </>
    );
  }

  return (
    <>
      <PublicNavbar />
      <main className="flex-1">
        <Hero />
        <Features />
        <HowItWorks />
        <FeaturedBooks />
        <CTA />
      </main>
    </>
  );
}
