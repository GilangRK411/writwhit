"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UserResponse } from "@/types/api";

interface AuthState {
  user: UserResponse | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  _hydrated: boolean;
}

interface AuthActions {
  setAuth: (user: UserResponse, accessToken: string) => void;
  updateAccessToken: (accessToken: string) => void;
  logout: () => void;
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

      updateAccessToken: (accessToken) =>
        set((state) => ({ accessToken, user: state.user })),

      logout: () =>
        set({ user: null, accessToken: null, isAuthenticated: false }),

      setHydrated: () => set({ _hydrated: true }),
    }),
    {
      name: "writwhit-auth",
      onRehydrateStorage: () => (state) => {
        if (state) state._hydrated = true;
      },
    }
  )
);
