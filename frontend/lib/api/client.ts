"use client";

import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken, clearCsrfToken } from "@/lib/api/csrf";
import { refreshAccessToken } from "@/lib/api/auth";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError, type Response, type ErrorResponse } from "@/types/api";

interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  /** Skip CSRF header injection (used by GET). */
  skipCsrf?: boolean;
  /** Skip Authorization header (used by login/register). */
  skipAuth?: boolean;
  /** Optional extra headers. */
  headers?: Record<string, string>;
  /** Internal: marks this call as a retry so we don't loop forever. */
  _isRetry?: boolean;
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Build headers + body, fetch, unwrap the {code,message,data} envelope, and
 * translate non-JSON responses (Next.js 404 HTML / Caddy 502) into a friendly
 * "Backend not reachable" ApiError. Throws ApiError on any failure.
 */
async function doRequest<T>(
  method: string,
  path: string,
  body: unknown,
  opts: RequestOptions
): Promise<T> {
  const url = buildApiUrl(path, opts.query);

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(opts.headers ?? {}),
  };

  // Auth header
  if (!opts.skipAuth) {
    const token = useAuthStore.getState().accessToken;
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  // Body
  let payload: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  // CSRF (unsafe methods only, when reachable). ensureCsrfToken fetches
  // GET /csrf/token on first call and caches the result; the browser also
  // automatically sends the writwhit_csrf cookie (set by /csrf/token) on
  // the same-origin request — the backend's double-submit check passes.
  if (UNSAFE_METHODS.has(method.toUpperCase()) && !opts.skipCsrf) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  let res: Response<T> | ErrorResponse | null = null;
  try {
    const fetchRes = await fetch(url, {
      method: method.toUpperCase(),
      headers,
      credentials: "include",
      body: payload,
      signal: opts.signal,
    });
    const text = await fetchRes.text();
    const contentType = fetchRes.headers.get("content-type") ?? "";
    let parsedJson = false;
    try {
      res = text ? (JSON.parse(text) as Response<T> | ErrorResponse) : null;
      parsedJson = true;
    } catch {
      res = null;
      parsedJson = false;
    }

    if (!fetchRes.ok) {
      // If the response was NOT JSON (e.g. Next.js's HTML 404 page, or
      // Caddy's 502 Bad Gateway HTML), treat it as "backend not reachable"
      // so callers can prompt users to try demo mode.
      const looksLikeHtml =
        !parsedJson || contentType.includes("text/html") || /^<!doctype html|^\s*<html/i.test(text);
      if (looksLikeHtml || fetchRes.status === 404 || fetchRes.status === 502 || fetchRes.status === 503) {
        throw new ApiError(
          "Backend not reachable — try demo mode",
          0,
          { status: fetchRes.status, details: text.slice(0, 200) }
        );
      }
      const msg =
        (res && "message" in res && res.message) ||
        `Request failed (${fetchRes.status})`;
      const code =
        (res && "code" in res && typeof res.code === "number" && res.code) ||
        fetchRes.status;
      throw new ApiError(msg, code, { status: fetchRes.status, details: res });
    }

    // Unwrap envelope: backend returns {code, message, data}.
    // code mirrors the HTTP status (200 OK, 201 Created, etc.) so we treat
    // any 2xx envelope code (or the legacy 0) as success.
    if (res && typeof res === "object" && "data" in res && "code" in res) {
      // Debug: log the raw envelope so you can see the backend response shape.
      console.log("[DEBUG] API envelope:", {
        method,
        path,
        code: res.code,
        hasData: res.data !== null && res.data !== undefined,
        dataKeys: res.data && typeof res.data === "object" ? Object.keys(res.data).slice(0, 10) : "n/a",
      });
      const isSuccess = res.code === 0 || (res.code >= 200 && res.code < 300);
      if (!isSuccess) {
        throw new ApiError(
          (res as ErrorResponse).message || "Request failed",
          res.code,
          { details: res }
        );
      }
      return (res as Response<T>).data as T;
    }

    // If body wasn't an envelope (e.g. raw JSON), return as-is.
    return res as unknown as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Network error (backend not reachable, DNS failure, etc.)
    throw new ApiError(
      "Network error — backend not reachable",
      0,
      { details: err }
    );
  }
}

/**
 * Wrapper around doRequest that adds TWO retry strategies:
 *
 * 1. CSRF retry (403): if the backend rejects with a 403 CSRF-related error,
 *    clears the cached token, refetches a fresh one, and retries once.
 *
 * 2. Access token refresh (401): if the backend rejects with 401 (access
 *    token expired), calls POST /auth/refresh to obtain a new access token,
 *    then retries the original request with the new token. The refresh
 *    function uses a promise lock so concurrent 401s only trigger ONE
 *    refresh call. If refresh fails (refresh token also expired), the user
 *    is logged out + the original 401 error is re-thrown.
 *
 * Both retries are guarded by `_isRetry` to prevent infinite loops.
 */
async function request<T>(
  method: string,
  path: string,
  body: unknown,
  opts: RequestOptions = {}
): Promise<T> {
  try {
    return await doRequest<T>(method, path, body, opts);
  } catch (err) {
    // ── 401: access token expired → refresh + retry ──
    if (err instanceof ApiError && err.code === 401 && !opts._isRetry) {
      // Don't refresh for auth endpoints themselves (login/register/refresh)
      // — they use skipAuth and a 401 there means wrong credentials.
      const isAuthEndpoint =
        path === "/auth/login" ||
        path === "/auth/register" ||
        path === "/auth/refresh";
      if (!isAuthEndpoint) {
        console.log("[auth] 401 received — attempting token refresh...");
        const newToken = await refreshAccessToken();
        if (newToken) {
          // Refresh succeeded — retry the original request with the new token.
          // The doRequest function reads accessToken from the store on each
          // call, so the retry will automatically use the updated token.
          return await doRequest<T>(method, path, body, { ...opts, _isRetry: true });
        }
        // Refresh failed — user is now logged out (refreshAccessToken clears
        // state on failure). Re-throw the original 401 error.
      }
    }

    // ── 403 CSRF: clear + refetch + retry ──
    if (err instanceof ApiError && err.code === 403 && !opts._isRetry) {
      const msg = (err.message || "").toLowerCase();
      const isCsrfRelated =
        msg.includes("csrf") ||
        msg.includes("missing csrf cookie") ||
        msg.includes("missing csrf token") ||
        msg.includes("csrf token mismatch") ||
        msg.includes("invalid csrf token");
      if (isCsrfRelated) {
        // Clear cached token + cookie state, then refetch + retry.
        clearCsrfToken();
        return await doRequest<T>(method, path, body, { ...opts, _isRetry: true });
      }
    }

    throw err;
  }
}

/** GET helper. */
export function apiGet<T>(path: string, opts?: RequestOptions) {
  return request<T>("GET", path, undefined, opts);
}

/** POST helper. */
export function apiPost<T>(path: string, body?: unknown, opts?: RequestOptions) {
  return request<T>("POST", path, body, opts);
}

/** PATCH helper. */
export function apiPatch<T>(path: string, body?: unknown, opts?: RequestOptions) {
  return request<T>("PATCH", path, body, opts);
}

/** PUT helper. */
export function apiPut<T>(path: string, body?: unknown, opts?: RequestOptions) {
  return request<T>("PUT", path, body, opts);
}

/** DELETE helper. */
export function apiDelete<T>(path: string, opts?: RequestOptions) {
  return request<T>("DELETE", path, undefined, opts);
}
