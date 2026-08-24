"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UserResponse } from "@/types/api";

interface AuthState {
  user: UserResponse | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  /** Hydration flag — true once the persisted store has been loaded. */
  _hydrated: boolean;
}

interface AuthActions {
  /** Set user + access token (called after successful login/register). */
  setAuth: (user: UserResponse, accessToken: string) => void;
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
      isAuthenticated: false,
      _hydrated: false,

      setAuth: (user, accessToken) =>
        set({ user, accessToken, isAuthenticated: true }),

      logout: () =>
        set({ user: null, accessToken: null, isAuthenticated: false }),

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