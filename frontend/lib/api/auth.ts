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
 * Stores user + accessToken + refreshToken in the Zustand auth store on
 * success.
 */
export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await apiPost<AuthResponse>(
    "/auth/login",
    payload,
    { skipAuth: true } // no Bearer token yet (login is bootstrap), but CSRF IS required
  );
  useAuthStore.getState().setAuth(res.user, res.access_token, res.refresh_token);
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
  useAuthStore.getState().setAuth(res.user, res.access_token, res.refresh_token);
  return res;
}

/**
 * GET /users/me → UserResponse.
 * (Used to re-hydrate the user from the access token.)
 */
export async function getMe(): Promise<UserResponse> {
  return apiGet<UserResponse>("/users/me");
}

// ─── Refresh token machinery ───────────────────────────────────────────
//
// The Go backend issues access tokens with a short TTL (default 15 min) +
// refresh tokens with a longer TTL (default 7 days). When an access token
// expires, the client calls POST /auth/refresh to obtain a new pair.
//
// The refresh token is stored in TWO places:
//   1. The Zustand auth store (refreshToken field) — for manual refresh.
//   2. The writwhit_refresh httpOnly cookie (set by the backend) — sent
//      automatically on same-origin requests via credentials: "include".
//
// We try the body first, then fall back to the cookie (the backend checks
// both). The cookie is the more reliable source because it survives page
// reloads and isn't readable by JS (more secure).
//
// Refresh token ROTATION: each refresh returns a NEW refresh_token — the
// old one is invalidated server-side. We update the store on every refresh.

/** Promise lock — prevents multiple simultaneous refresh calls.
 *  If 5 requests fail 401 at the same time, they all await this ONE
 *  refresh promise, then retry with the new token. */
let refreshPromise: Promise<string | null> | null = null;

/**
 * Call POST /auth/refresh to obtain a new access + refresh token pair.
 *
 * Uses the stored refresh_token (from auth store) in the request body.
 * Falls back to the writwhit_refresh httpOnly cookie (sent automatically
 * via credentials: "include") if the body is empty.
 *
 * On success:
 *   - Updates auth store with new access_token + refresh_token (rotation).
 *   - Returns the new access_token.
 *
 * On failure:
 *   - Clears auth state (logout) — the refresh token is invalid/expired.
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
      const { refreshToken } = useAuthStore.getState();
      // Body is optional — backend also checks the writwhit_refresh cookie.
      const body: { refresh_token?: string } = {};
      if (refreshToken) body.refresh_token = refreshToken;

      const res = await apiPost<AuthResponse>("/auth/refresh", body, {
        skipAuth: true, // no Bearer token — refresh uses the refresh_token
        skipCsrf: true, // refresh endpoint is exempt from CSRF per Go router
      });

      // Update tokens in store (rotation — new refresh_token replaces old).
      useAuthStore.getState().updateTokens(res.access_token, res.refresh_token);
      // Update user too (backend may return updated user data).
      if (res.user) {
        useAuthStore.setState({ user: res.user });
      }

      console.log("[auth] access token refreshed successfully");
      return res.access_token;
    } catch (err) {
      // Refresh failed — refresh_token is invalid/expired. Force logout.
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
