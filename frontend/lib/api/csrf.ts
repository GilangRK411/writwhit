"use client";

import { buildApiUrl } from "@/lib/config";

const CSRF_STORAGE_KEY = "writwhit-csrf-token";
let cachedCsrfToken: string | null = null;
let inflightCsrf: Promise<string | null> | null = null;

/** Read cached CSRF token. */
function readCachedToken(): string | null {
  if (cachedCsrfToken) return cachedCsrfToken;
  if (typeof window === "undefined") return null;

  try {
    const token = window.sessionStorage.getItem(CSRF_STORAGE_KEY);
    if (token) {
      cachedCsrfToken = token;
      return token;
    }
  } catch {
  }

  return null;
}

/** Cache CSRF token in memory and sessionStorage. */
function writeCachedToken(token: string) {
  cachedCsrfToken = token;

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(CSRF_STORAGE_KEY, token);
    } catch {
    }
  }
}

/** Fetch and cache the CSRF token. */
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
      const token: string | undefined =
        body?.data?.token ?? body?.token ?? body?.csrf_token;

      if (typeof token === "string" && token.length > 0) {
        writeCachedToken(token);
        return token;
      }

      return null;
    } catch {
      return null;
    } finally {
      inflightCsrf = null;
    }
  })();

  return inflightCsrf;
}

/** Clear cached CSRF token. */
export function clearCsrfToken() {
  cachedCsrfToken = null;

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
    } catch {
    }
  }
}