"use client";

import { useSyncExternalStore } from "react";
import { PublicNavbar } from "@/components/layouts/public-navbar";
import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { HowItWorks } from "@/components/landing/how-it-works";
import { FeaturedBooks } from "@/components/landing/featured-books";
import { CTA } from "@/components/landing/cta";
import { AuthNavbar } from "@/components/layouts/auth-navbar";
import { AuthHome } from "@/components/home/auth-home";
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

export default function Home() {
  const hydrated = useSyncExternalStore(
    subscribe,
    getHydrated,
    getServerHydrated
  );
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!hydrated) {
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
    const user = useAuthStore.getState().user;
    return (
      <>
        <AuthNavbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          <AuthHome user={user} />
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
