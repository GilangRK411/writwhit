"use client";

import { apiPost, apiGet } from "@/lib/api/client";
import { clearCsrfToken } from "@/lib/api/csrf";
import { useAuthStore } from "@/stores/auth-store";
import type { AuthResponse, UserResponse } from "@/types/api";

export interface LoginPayload {
  email_or_username: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  display_name?: string;
  birth_date?: string;
}

/**
 * POST /auth/login → AuthResponse.
 * Fetches a CSRF token first (via ensureCsrfToken inside apiPost) because
 * the Go backend's CSRF Protect middleware runs GLOBALLY — it applies to
 * every unsafe method including /auth/login. The browser automatically
 * sends the writwhit_csrf cookie (set by GET /csrf/token) on the same-origin
 * login request, so the double-submit check passes.
 *
 * Stores user + accessToken in the Zustand auth store. The refresh_token is
 * NOT stored client-side — the backend sets it as a writwhit_refresh httpOnly
 * cookie (Set-Cookie response header), which the browser manages entirely.
 */
export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await apiPost<AuthResponse>(
    "/auth/login",
    payload,
    { skipAuth: true } // no Bearer token yet (login is bootstrap), but CSRF IS required
  );
  useAuthStore.getState().setAuth(res.user, res.access_token);
  return res;
}

/**
 * POST /auth/register → AuthResponse.
 * Same handling as login — CSRF is required.
 */
export async function register(payload: RegisterPayload): Promise<AuthResponse> {
  const res = await apiPost<AuthResponse>(
    "/auth/register",
    payload,
    { skipAuth: true }
  );
  useAuthStore.getState().setAuth(res.user, res.access_token);
  return res;
}

/**
 * GET /users/me → UserResponse.
 * (Used to re-hydrate the user from the access token.)
 */
export async function getMe(): Promise<UserResponse> {
  return apiGet<UserResponse>("/users/me");
}

// ─── Refresh token machinery (httpOnly cookie based) ───────────────────
//
// The Go backend issues access tokens with a short TTL (default 15 min).
// When an access token expires, the client calls POST /auth/refresh with
// an EMPTY body — the refresh_token is read from the writwhit_refresh
// httpOnly cookie that the backend set on login/register.
//
// The browser sends the cookie automatically on same-origin requests via
// credentials: "include" (set in the API client). The frontend NEVER reads
// or stores the refresh_token — it's invisible to JavaScript (XSS-safe).
//
// Refresh token ROTATION: each refresh response includes a Set-Cookie header
// with the NEW refresh_token (rotated server-side). The browser updates the
// cookie automatically. The old refresh_token is invalidated server-side.
//
// This is the most secure approach — the frontend has zero knowledge of the
// refresh_token value, so even if XSS runs on the page, the attacker cannot
// steal the refresh_token.

/** Promise lock — prevents multiple simultaneous refresh calls.
 *  If 5 requests fail 401 at the same time, they all await this ONE
 *  refresh promise, then retry with the new token. */
let refreshPromise: Promise<string | null> | null = null;

/**
 * Call POST /auth/refresh to obtain a new access token.
 *
 * Sends an EMPTY body — the refresh_token is read from the writwhit_refresh
 * httpOnly cookie by the backend (browser sends it automatically via
 * credentials: "include").
 *
 * On success:
 *   - Updates auth store with the new access_token only (refresh_token is
 *     handled entirely by the backend via Set-Cookie — frontend never sees it).
 *   - Returns the new access_token.
 *
 * On failure:
 *   - Clears auth state (logout) — the refresh cookie is invalid/expired.
 *   - Returns null.
 *
 * This function is idempotent — if called multiple times concurrently,
 * only ONE network request is made (others await the same promise).
 */
export function refreshAccessToken(): Promise<string | null> {
  // If a refresh is already in-flight, return the existing promise.
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      // EMPTY body — backend reads writwhit_refresh cookie (httpOnly).
      // The cookie is sent automatically because apiPost uses
      // credentials: "include".
      const res = await apiPost<AuthResponse>("/auth/refresh", {}, {
        skipAuth: true, // no Bearer token — refresh uses the cookie
        skipCsrf: true, // refresh endpoint is exempt from CSRF per Go router
      });

      // Update only the access token in the store.
      // refresh_token rotation is handled by the backend via Set-Cookie
      // response header — the browser updates the cookie automatically.
      useAuthStore.getState().updateAccessToken(res.access_token);
      // Update user too (backend may return updated user data).
      if (res.user) {
        useAuthStore.setState({ user: res.user });
      }

      console.log("[auth] access token refreshed successfully (via httpOnly cookie)");
      return res.access_token;
    } catch (err) {
      // Refresh failed — refresh cookie is invalid/expired. Force logout.
      console.warn("[auth] refresh failed — logging out", err);
      useAuthStore.getState().logout();
      clearCsrfToken();
      return null;
    } finally {
      // Clear the lock so future 401s can trigger a new refresh.
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/** Check if a refresh is currently in-flight (used by client.ts to decide
 *  whether to queue or retry). */
export function isRefreshing(): boolean {
  return refreshPromise !== null;
}

/**
 * POST /auth/logout → {logged_out: true}.
 *
 * Sends Authorization: Bearer <accessToken> (auto-injected by apiPost from
 * the auth store) + X-CSRF-Token (auto-injected by ensureCsrfToken because
 * POST is an unsafe method). The backend revokes the session, rotates the
 * refresh-token allowlist, and expires the writwhit_refresh + writwhit_csrf
 * cookies via Set-Cookie response headers (browser clears them
 * automatically).
 *
 * Local state (auth store + CSRF cache) is cleared on success OR failure —
 * we don't want a stale session lingering client-side even if the server
 * call fails (e.g. backend down, token already expired).
 *
 * @param allDevices When true, revokes every session for the user (all
 *                   devices). When false (default), revokes only the
 *                   current session.
 * @returns `{ success, logged_out }` — `success=false` if the backend call
 *          failed (but local state was still cleared).
 */
export async function logout(
  allDevices = false
): Promise<{ success: boolean; logged_out: boolean }> {
  let success = true;
  try {
    await apiPost<{ logged_out: boolean }>("/auth/logout", {
      all_devices: allDevices,
    });
  } catch (err) {
    // Best-effort: backend may be unreachable, or token already expired.
    // Either way, clear local state so the UI flips to non-auth.
    success = false;
    console.warn("[auth] logout: backend call failed, clearing local state anyway", err);
  }
  useAuthStore.getState().logout();
  clearCsrfToken();
  return { success, logged_out: true };
}