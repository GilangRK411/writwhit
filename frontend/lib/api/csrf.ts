"use client";

import { buildApiUrl } from "@/lib/config";

const CSRF_STORAGE_KEY = "writwhit-csrf-token";
let cachedCsrfToken: string | null = null;
let inflightCsrf: Promise<string | null> | null = null;

/** Read CSRF token from in-memory cache (or sessionStorage for reload-survival). */
function readCachedToken(): string | null {
  if (cachedCsrfToken) return cachedCsrfToken;
  if (typeof window === "undefined") return null;
  try {
    const fromStorage = window.sessionStorage.getItem(CSRF_STORAGE_KEY);
    if (fromStorage) {
      cachedCsrfToken = fromStorage;
      return fromStorage;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Persist CSRF token to in-memory cache + sessionStorage. */
function writeCachedToken(token: string) {
  cachedCsrfToken = token;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(CSRF_STORAGE_KEY, token);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Ensure we have a CSRF token. If the backend is reachable, fetches
 * GET /csrf/token (dev: http://localhost:8080/csrf/token;
 * prod: /csrf/token?XTransformPort=8080) and caches the result.
 * If the backend is unreachable, resolves to null (caller should skip
 * the X-CSRF-Token header gracefully).
 */
export async function ensureCsrfToken(): Promise<string | null> {
  const cached = readCachedToken();
  if (cached) return cached;

  if (inflightCsrf) return inflightCsrf;

  inflightCsrf = (async () => {
    try {
      const url = buildApiUrl("/csrf/token");
      const res = await fetch(url, {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      const body = await res.json().catch(() => null);
      // Backend returns envelope `{code, message, data: {token}}` or `{token}`.
      const token: string | undefined =
        body?.data?.token ?? body?.token ?? body?.csrf_token;
      if (typeof token === "string" && token.length > 0) {
        writeCachedToken(token);
        return token;
      }
      return null;
    } catch {
      // Backend not reachable — return null so callers can skip gracefully.
      return null;
    } finally {
      inflightCsrf = null;
    }
  })();

  return inflightCsrf;
}

/** Clear the CSRF token cache (called on logout). */
export function clearCsrfToken() {
  cachedCsrfToken = null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}
