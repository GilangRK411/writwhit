/**
 * Centralized frontend routing — single source of truth for every page path
 * and every navigation in the WritWhit frontend.
 *
 * WHY THIS EXISTS
 * ───────────────
 * Previously page paths ("/login", "/register", "/books/:id", …) were
 * hard-coded as string literals scattered across 13+ components, and
 * navigation used Next.js's client-side <Link> / router.push() — which
 * performs an SPA transition. In practice SPA transitions occasionally left
 * data un-fetched (TanStack Query cache + Zustand persist hydration timing),
 * so the product decision is: EVERY cross-page navigation now performs a
 * FULL browser reload. Same-page interactions (inline edit on the book page,
 * tab switches, in-page hash anchors) stay SPA.
 *
 * WHAT LIVES HERE
 * ───────────────
 *   • ROUTES          — static page path constants ("/", "/login", "/register")
 *   • ANCHORS         — in-page hash fragments (same-page scroll, NOT a reload)
 *   • buildBookPath / buildChapterPath / buildUserPath — dynamic route builders
 *   • navigate()      — full-reload navigation (window.location.href)
 *   • navigateTo*()   — convenience wrappers for the common destinations
 *   • reloadPage()    — reload the current URL (used by "Retry" buttons)
 *
 * IMPORTANT — frontend routes vs backend API endpoints
 * ─────────────────────────────────────────────────────
 * The string "/books/:id" means TWO different things in this codebase:
 *   1. The FRONTEND PAGE at /books/:id (what this file builds) — a React
 *      route rendered by the Next.js App Router.
 *   2. The BACKEND API endpoint at /books/:id (called by lib/api/*.ts via
 *      buildApiUrl() in lib/config.ts) — served by the Go backend on :8080.
 * They happen to share a shape but live in different layers. This file ONLY
 * owns #1. The backend paths in lib/api/*.ts are intentionally untouched.
 *
 * USAGE
 * ─────
 *   // In JSX — prefer a plain <a> (native full reload on click):
 *   import { ROUTES, buildBookPath } from "@/lib/router";
 *   <a href={ROUTES.LOGIN}>Sign in</a>
 *   <a href={buildBookPath(book.id)}>{book.title}</a>
 *
 *   // Programmatic (after login / logout / etc.):
 *   import { navigateToHome } from "@/lib/router";
 *   await logout();
 *   navigateToHome();   // full reload to "/"
 */

// Every static frontend page path lives here. Components must NEVER hard-code
// a path string — import from ROUTES or use a build*Path() helper instead.

export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
} as const;

// These are NOT route changes — clicking them only updates the URL hash and
// scrolls to the target element on the SAME page. They deliberately do NOT
// trigger a full reload. Centralized here so all URL-shaped strings live in one place.

export const ANCHORS = {
  BOOK_CHAPTERS: "#chapters",
} as const;

/** Frontend book detail page — `/books/:bookId`. */
export function buildBookPath(bookId: string | number): string {
  return `/books/${bookId}`;
}

export function buildChapterPath(chapterId: string | number): string {
  return `/chapters/${chapterId}`;
}

/** Frontend public profile page — `/users/:username`. */
export function buildUserPath(username: string): string {
  return `/users/${encodeURIComponent(username)}`;
}

// These deliberately use window.location.href / window.location.replace
// (NOT Next.js router.push) so the browser performs a FULL reload. The whole
// app remounts, TanStack Query cache is re-seeded, and Zustand persist
// re-hydrates cleanly — this is the intended behavior for EVERY cross-page transition.

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function navigate(
  path: string,
  options: { replace?: boolean } = {}
): void {
  if (!isBrowser()) return;
  if (options.replace) {
    window.location.replace(path);
  } else {
    window.location.href = path;
  }
}

/** Reload the current URL (full reload) — used by "Retry" buttons. */
export function reloadPage(): void {
  if (!isBrowser()) return;
  window.location.reload();
}

// Each wraps navigate() with the right path + `replace` semantics for the
// common destinations. Call these instead of navigate() directly when
// possible — they encode the "should Back be skipped?" decision in one place.
export function navigateToHome(): void {
  navigate(ROUTES.HOME, { replace: true });
}

/** Full reload to the login page. */
export function navigateToLogin(): void {
  navigate(ROUTES.LOGIN);
}

/** Full reload to the register page. */
export function navigateToRegister(): void {
  navigate(ROUTES.REGISTER);
}

/** Full reload to a book detail page. */
export function navigateToBook(bookId: string | number): void {
  navigate(buildBookPath(bookId));
}

/** Full reload to a chapter detail page. */
export function navigateToChapter(chapterId: string | number): void {
  navigate(buildChapterPath(chapterId));
}

/** Full reload to a user's public profile page. */
export function navigateToUser(username: string): void {
  navigate(buildUserPath(username));
}