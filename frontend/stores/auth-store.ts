"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UserResponse } from "@/types/api";

interface AuthState {
  user: UserResponse | null;
  accessToken: string | null;
  /** Refresh token — used to obtain a new access token when the current
   *  one expires (default 15 min TTL in the Go backend). Stored for
   *  manual refresh; also mirrored in the writwhit_refresh httpOnly cookie
   *  (set by the backend) for cookie-based refresh. */
  refreshToken: string | null;
  isAuthenticated: boolean;
  /** Hydration flag — true once the persisted store has been loaded. */
  _hydrated: boolean;
}

interface AuthActions {
  /** Set user + tokens (called after successful login/register/refresh). */
  setAuth: (user: UserResponse, accessToken: string, refreshToken?: string | null) => void;
  /** Update only the tokens (used by the 401 refresh interceptor — user
   *  stays the same, only access + refresh tokens rotate). */
  updateTokens: (accessToken: string, refreshToken?: string | null) => void;
  /** Clear all auth state (logout). */
  logout: () => void;
  /** Internal — mark the persisted store as hydrated. */
  setHydrated: () => void;
}

type AuthStore = AuthState & AuthActions;

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      _hydrated: false,

      setAuth: (user, accessToken, refreshToken = null) =>
        set({
          user,
          accessToken,
          refreshToken: refreshToken ?? undefined,
          isAuthenticated: true,
        }),

      updateTokens: (accessToken, refreshToken = null) =>
        set((state) => ({
          accessToken,
          // Only overwrite refreshToken if a new one is provided (rotation).
          refreshToken: refreshToken ?? state.refreshToken,
        })),

      logout: () =>
        set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false }),

      setHydrated: () => set({ _hydrated: true }),
    }),
    {
      name: "writwhit-auth", // localStorage key
      onRehydrateStorage: () => (state) => {
        // Mark hydrated after the store has loaded persisted state.
        if (state) state._hydrated = true;
      },
    }
  )
);
