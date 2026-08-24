/**
 * Centralized configuration for the WritWhit frontend API client.
 *
 * Two modes are supported:
 *
 * 1. DEV (localhost dev server — NODE_ENV=development):
 *    - Browser at http://localhost:3000
 *    - Go backend at http://localhost:8080
 *    - Browser calls SAME-ORIGIN relative URLs `/api/<path>` (e.g.
 *      `/api/auth/login`). The Next.js dev server's `rewrites()` in
 *      next.config.ts proxies these to `http://localhost:8080/<path>`
 *      (stripping the `/api/` prefix). Server-to-server forwarding — no CORS
 *      needed, cookies flow naturally (same-origin, no SameSite hassle).
 *    - The backend STILL receives `http://localhost:8080/auth/login` — only
 *      the browser-to-Next.js hop is `/api/auth/login`. So this matches the
 *      "backend URL = http://localhost:8080/<path>" contract.
 *
 * 2. PROD (behind Caddy gateway — see /home/z/my-project/Caddyfile):
 *    - Browser hits the gateway on port 81
 *    - Gateway routes by ?XTransformPort=<port> query param to the right port.
 *    - URLs look like: `/<path>?XTransformPort=8080` (relative, no /api/ prefix
 *      — the gateway reverse-proxies as-is to the Go backend).
 *
 * Override:
 *   - Set `BACKEND_URL=http://my-host:8080` in the frontend's .env.local to
 *     point the dev proxy at a different backend host (server-side only —
 *     won't be exposed to the browser).
 *
 * IMPORTANT: The Go backend routes do NOT use an /api/ prefix
 * (router.go defines /auth/login, /books, /users/me, etc.). The /api/ prefix
 * is added in dev mode ONLY for the Next.js proxy to intercept — the proxy
 * strips it before forwarding. Do not add /api/ in prod mode.
 */

const BACKEND_PORT = "8080";
const isDev = process.env.NODE_ENV === "development";

/**
 * Build an API URL for the given path.
 *
 * @example (dev)    buildApiUrl("/auth/login")              // "/api/auth/login"
 *                                                          (proxied to http://localhost:8080/auth/login)
 * @example (prod)   buildApiUrl("/auth/login")              // "/auth/login?XTransformPort=8080"
 * @example          buildApiUrl("/books", { page: 1 })      // (dev)  "/api/books?page=1"
 *                                                          // (prod) "/books?page=1&XTransformPort=8080"
 */
export function buildApiUrl(
  path: string,
  extraQuery?: Record<string, string | number | undefined>
): string {
  // Normalize leading slash.
  const normalized = path.startsWith("/") ? path : `/${path}`;

  // Defensive: strip any /api/ prefix the caller might have already included.
  const trimmed = normalized.startsWith("/api/")
    ? normalized.slice("/api".length)
    : normalized;

  // Build query string.
  const params = new URLSearchParams();
  if (!isDev) {
    // Prod mode: append XTransformPort so the Caddy gateway routes correctly.
    params.set("XTransformPort", BACKEND_PORT);
  }
  if (extraQuery) {
    for (const [k, v] of Object.entries(extraQuery)) {
      if (v !== undefined && v !== null) {
        params.set(k, String(v));
      }
    }
  }
  const queryString = params.toString();
  const pathWithQuery = queryString ? `${trimmed}?${queryString}` : trimmed;

  // Dev mode: prepend /api so Next.js's dev proxy (next.config.ts rewrites)
  // intercepts and forwards to the Go backend. The proxy strips /api/ before
  // forwarding, so the backend receives `/<path>` as expected.
  if (isDev) {
    return `/api${pathWithQuery}`;
  }
  return pathWithQuery;
}

// Exposed for debugging / logging from other modules.
export const API_MODE = isDev ? "dev" : "prod";
export const API_BASE_URL = isDev ? "/api (proxied to :8080)" : "(relative, via gateway)";
