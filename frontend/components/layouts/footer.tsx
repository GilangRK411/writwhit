"use client";

import { useSyncExternalStore } from "react";
import { Twitter, Github, Instagram } from "lucide-react";
import { Logo } from "@/components/landing/logo";
import { DotGridPattern } from "@/components/landing/patterns";
import { ROUTES } from "@/lib/router";
import { useAuthStore } from "@/stores/auth-store";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Browse", href: ROUTES.HOME },
      { label: "Categories", href: ROUTES.HOME },
      { label: "Tags", href: ROUTES.HOME },
      { label: "Create", href: ROUTES.REGISTER },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: ROUTES.HOME },
      { label: "Contact", href: ROUTES.HOME },
      { label: "Careers", href: ROUTES.HOME },
      { label: "Blog", href: ROUTES.HOME },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help Center", href: ROUTES.HOME },
      { label: "Privacy", href: ROUTES.HOME },
      { label: "Terms", href: ROUTES.HOME },
      { label: "API", href: ROUTES.HOME },
    ],
  },
];

const SOCIALS = [
  { icon: Twitter, label: "Twitter", href: ROUTES.HOME },
  { icon: Github, label: "GitHub", href: ROUTES.HOME },
  { icon: Instagram, label: "Instagram", href: ROUTES.HOME },
];

// Auth-store hydration tracking (same pattern as app/page.tsx).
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

export function Footer() {
  const hydrated = useSyncExternalStore(
    subscribe,
    getHydrated,
    getServerHydrated
  );
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (hydrated && isAuthenticated) {
    return (
      <footer className="mt-auto relative bg-zinc-950 text-zinc-400">
        <div
          aria-hidden
          className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-orange-500 via-orange-400 to-orange-600"
        />
        <div className="relative z-10 mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 sm:flex-row sm:px-6 lg:px-8">
          <Logo size="sm" onDark />
          <p className="order-last text-xs text-zinc-500 sm:order-none">
            &copy; 2024 WritWhit. All rights reserved.
          </p>
          <div className="flex items-center gap-1">
            {SOCIALS.map((social) => (
              <a
                key={social.label}
                href={social.href}
                aria-label={social.label}
                className="rounded-full p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-orange-400"
              >
                <social.icon className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="mt-auto relative bg-zinc-950 text-zinc-400">
      <div
        aria-hidden
        className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-orange-500 via-orange-400 to-orange-600"
      />
      <DotGridPattern className="text-zinc-800/60" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 pt-14">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 lg:gap-12">
          <div className="col-span-2 md:col-span-1">
            <Logo size="sm" onDark />
            <p className="mt-4 text-sm text-zinc-500 leading-relaxed max-w-xs">
              Read &amp; Write Stories That Matter.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold text-zinc-50 tracking-wide uppercase">
                {col.title}
              </h3>
              <ul className="mt-4 space-y-2">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-sm text-zinc-400 hover:text-orange-500 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-8 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-zinc-500">
            &copy; 2024 WritWhit. All rights reserved.
          </p>
          <div className="flex items-center gap-1">
            {SOCIALS.map((social) => (
              <a
                key={social.label}
                href={social.href}
                aria-label={social.label}
                className="text-zinc-500 hover:text-orange-400 hover:bg-zinc-800 rounded-full p-2 transition-colors"
              >
                <social.icon className="h-5 w-5" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
