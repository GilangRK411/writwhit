// Centralized frontend routes and full-reload navigation.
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

export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
} as const;

// In-page anchors; these do not trigger a full reload.
export const ANCHORS = {
  BOOK_CHAPTERS: "#chapters",
} as const;

// Dynamic frontend paths.
export function buildBookPath(bookId: string | number): string {
  return `/books/${bookId}`;
}

export function buildChapterPath(chapterId: string | number): string {
  return `/chapters/${chapterId}`;
}

export function buildUserPath(username: string): string {
  return `/users/${encodeURIComponent(username)}`;
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

// Full browser reload navigation.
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

// Reload the current page.
export function reloadPage(): void {
  if (!isBrowser()) return;
}

export function navigateToHome(): void {
  navigate(ROUTES.HOME, { replace: true });
}

export function navigateToLogin(): void {
  navigate(ROUTES.LOGIN);
}

export function navigateToRegister(): void {
  navigate(ROUTES.REGISTER);
}

export function navigateToBook(bookId: string | number): void {
  navigate(buildBookPath(bookId));
}

export function navigateToChapter(chapterId: string | number): void {
  navigate(buildChapterPath(chapterId));
}

export function navigateToUser(username: string): void {
  navigate(buildUserPath(username));
}
