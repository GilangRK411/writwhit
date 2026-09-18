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

function setAuthCookie() {
  if (typeof document === "undefined") return;
  document.cookie = "auth_status=1; path=/; max-age=604800; SameSite=Lax";
}

function clearAuthCookie() {
  if (typeof document === "undefined") return;
  document.cookie = "auth_status=; path=/; max-age=0";
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await apiPost<AuthResponse>("/auth/login", payload, {
    skipAuth: true,
  });

  useAuthStore.getState().setAuth(res.user, res.access_token);
  setAuthCookie();
  return res;
}

export async function register(
  payload: RegisterPayload
): Promise<AuthResponse> {
  const res = await apiPost<AuthResponse>("/auth/register", payload, {
    skipAuth: true,
  });

  useAuthStore.getState().setAuth(res.user, res.access_token);
  setAuthCookie();
  return res;
}

export async function getMe(): Promise<UserResponse> {
  return apiGet<UserResponse>("/users/me");
}

export async function sendVerificationEmail(): Promise<void> {
  await apiPost<void>("/auth/send-verification", {});
}

export async function verifyEmail(
  token: string
): Promise<{ verified: boolean }> {
  return apiPost<{ verified: boolean }>(
    "/auth/verify-email",
    { token },
    { skipAuth: true }
  );
}

export interface ChangeEmailPayload {
  current_password: string;
  new_email: string;
  confirm_email: string;
}

export async function changeEmail(
  payload: ChangeEmailPayload
): Promise<UserResponse> {
  return apiPost<UserResponse>("/users/me/email", payload);
}

export interface ChangePasswordPayload {
  old_password: string;
  new_password: string;
}

export async function changePassword(
  payload: ChangePasswordPayload
): Promise<void> {
  await apiPost<void>("/users/me/password", payload);
}

export function clearLocalAuthState() {
  useAuthStore.getState().logout();
  clearCsrfToken();
  clearAuthCookie();
}

let refreshPromise: Promise<string | null> | null = null;

export function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await apiPost<AuthResponse>(
        "/auth/refresh",
        {},
        {
          skipAuth: true,
          skipCsrf: true,
        }
      );

      useAuthStore.getState().updateAccessToken(res.access_token);

      if (res.user) {
        useAuthStore.setState({ user: res.user });
      }

      return res.access_token;
    } catch (err) {
      console.warn("[auth] refresh failed — logging out", err);
      useAuthStore.getState().logout();
      clearCsrfToken();
      clearAuthCookie();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export function isRefreshing(): boolean {
  return refreshPromise !== null;
}

export async function logout(
  allDevices = false
): Promise<{ success: boolean; logged_out: boolean }> {
  let success = true;

  try {
    await apiPost<{ logged_out: boolean }>("/auth/logout", {
      all_devices: allDevices,
    });
  } catch (err) {
    success = false;
    console.warn(
      "[auth] logout: Server call failed, clearing local state anyway",
      err
    );
  }

  clearLocalAuthState();

  return { success, logged_out: true };
}
