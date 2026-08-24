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
 * Stores user + accessToken in the Zustand auth store on success.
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

/**
 * Logout: clear local state. The backend has a /auth/logout endpoint
 * we can call later — for now we just clear local state so the UI
 * flips back to the non-auth homepage.
 */
export async function logout(allDevices = false): Promise<{ success: boolean; logged_out: boolean }> {
  let success = true;
  try {
    await apiPost<{ logged_out: boolean }>("/auth/logout", {
      all_devices: allDevices,
    });
  } catch (err) {
    success = false;
    console.warn("[auth] logout: backend call failed, clearing local state anyway", err);
  }
  useAuthStore.getState().logout();
  clearCsrfToken();
  return { success, logged_out: true };
}
