'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User {
  id: string;
  email: string;
  role: 'USER' | 'ARBITER' | 'ADMIN' | 'STAFF';
  isVerified: boolean;
}

interface PersistedAuth {
  token: string | null;
  user: User | null;
}

interface AuthState extends PersistedAuth {
  hasHydrated: boolean;
  setAuth: (token: string, user: User) => void;
  clearAuth: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
}

function migrateAuth(persisted: unknown): PersistedAuth {
  const state = (persisted ?? {}) as { token?: string | null; user?: { role?: string } | null };
  if (!state.token || !state.user || state.user.role === 'CUSTOMER') {
    return { token: null, user: null };
  }
  return { token: state.token, user: state.user as User };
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
      version: 1,
      partialize: ({ token, user }): PersistedAuth => ({ token, user }),
      migrate: migrateAuth,
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

export function useAuth() {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const setAuth = useAuthStore((state) => state.setAuth);
  const logout = useAuthStore((state) => state.clearAuth);

  return {
    token,
    user,
    isAuthenticated: Boolean(token && user),
    isAdmin: user?.role === 'ADMIN',
    isStaff: user?.role === 'STAFF' || user?.role === 'ADMIN',
    hasHydrated,
    setAuth,
    logout,
  };
}
