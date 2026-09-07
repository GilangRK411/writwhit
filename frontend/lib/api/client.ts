"use client";

import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken, clearCsrfToken } from "@/lib/api/csrf";
import { refreshAccessToken } from "@/lib/api/auth";
import { getFingerprint } from "@/lib/api/fingerprint";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError, type Response, type ErrorResponse } from "@/types/api";

interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  skipCsrf?: boolean;
  skipAuth?: boolean;
  headers?: Record<string, string>;
  _isRetry?: boolean;
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Executes fetch, unwraps {code, message, data} envelope, and handles network/HTML errors. */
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

  if (!opts.skipAuth) {
    const token = useAuthStore.getState().accessToken;
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  let payload: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  if (UNSAFE_METHODS.has(method.toUpperCase()) && !opts.skipCsrf) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  // ── X-Fingerprint header ──
  try {
    const fp = await getFingerprint();
    if (fp) headers["X-Fingerprint"] = fp;
  } catch {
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
      const looksLikeHtml = !parsedJson || contentType.includes("text/html") || /^<!doctype html|^\s*<html/i.test(text);
      if (looksLikeHtml || fetchRes.status === 404 || fetchRes.status === 502 || fetchRes.status === 503) {
        throw new ApiError("Server not reachable — try demo mode", 0, { status: fetchRes.status, details: text.slice(0, 200) });
      }
      
      const msg = (res && "message" in res && res.message) || `Request failed (${fetchRes.status})`;
      const code = (res && "code" in res && typeof res.code === "number" && res.code) || fetchRes.status;
      throw new ApiError(msg, code, { status: fetchRes.status, details: res });
    }
    if (res && typeof res === "object" && "data" in res && "code" in res) {
      const isSuccess = res.code === 0 || (res.code >= 200 && res.code < 300);
      if (!isSuccess) {
        throw new ApiError((res as ErrorResponse).message || "Request failed", res.code, { details: res });
      }
      return (res as Response<T>).data as T;
    }
    return res as unknown as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("Network error — Server not reachable", 0, { details: err });
  }
}

/** Wraps doRequest with auto-retries for expired access tokens (401) and invalid CSRF (403). */
async function request<T>(
  method: string,
  path: string,
  body: unknown,
  opts: RequestOptions = {}
): Promise<T> {
  try {
    return await doRequest<T>(method, path, body, opts);
  } catch (err) {
    if (err instanceof ApiError && err.code === 401 && !opts._isRetry) {
      const isAuthEndpoint = path === "/auth/login" || path === "/auth/register" || path === "/auth/refresh";
      if (!isAuthEndpoint) {
        console.log("[auth] 401 received — attempting token refresh...");
        const newToken = await refreshAccessToken();
        if (newToken) {
          return await doRequest<T>(method, path, body, { ...opts, _isRetry: true });
        }
      }
    }

    if (err instanceof ApiError && err.code === 403 && !opts._isRetry) {
      const msg = (err.message || "").toLowerCase();
      const isCsrfRelated = msg.includes("csrf") || msg.includes("missing csrf cookie") || msg.includes("missing csrf token") || msg.includes("csrf token mismatch") || msg.includes("invalid csrf token");
      
      if (isCsrfRelated) {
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