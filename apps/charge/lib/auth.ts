'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User {
  id: string;
  email: string;
  role: 'USER' | 'ARBITER' | 'ADMIN' | 'STAFF';
  isVerified: boolean;
  phone?: string | null;
}

interface AuthState {
  token: string | null;
  user: User | null;
  hasHydrated: boolean;
  setAuth: (token: string, user: User) => void;
  clearAuth: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      hasHydrated: false,
      setAuth: (token, user) => set({ token, user }),
      clearAuth: () => set({ token: null, user: null }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: 'charge-auth',
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      // Migration: convert old 'CUSTOMER' role to 'USER'
      migrate: (persistedState: any) => {
        if (persistedState?.user?.role === 'CUSTOMER') {
          return {
            ...persistedState,
            user: {
              ...persistedState.user,
              role: 'USER',
            },
          };
        }
        return persistedState;
      },
    },
  ),
);

export function useAuth() {
  const { token, user, hasHydrated, setAuth, clearAuth } = useAuthStore();

  const isAuthenticated = !!token && !!user;
  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'STAFF' || user?.role === 'ADMIN';

  return {
    token,
    user,
    isAuthenticated,
    isAdmin,
    isStaff,
    hasHydrated,
    setAuth,
    logout: clearAuth,
  };
}
