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
  refreshToken: string | null;
  user: User | null;
}

interface AuthState extends PersistedAuth {
  hasHydrated: boolean;
  setAuth: (token: string, refreshToken: string, user: User) => void;
  setTokens: (token: string, refreshToken: string) => void;
  clearAuth: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
}

const ROLES: ReadonlyArray<User['role']> = ['USER', 'ARBITER', 'ADMIN', 'STAFF'];

function roleFromToken(token: string): User['role'] | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as {
      role?: string;
    };
    return ROLES.find((role) => role === payload.role) ?? null;
  } catch {
    return null;
  }
}

function migrateAuth(persisted: unknown): PersistedAuth {
  const state = (persisted ?? {}) as {
    token?: string | null;
    refreshToken?: string | null;
    user?: { role?: string } | null;
  };
  if (!state.token || !state.user || state.user.role === 'CUSTOMER') {
    return { token: null, refreshToken: null, user: null };
  }
  return { token: state.token, refreshToken: state.refreshToken ?? null, user: state.user as User };
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      refreshToken: null,
      user: null,
      hasHydrated: false,
      setAuth: (token, refreshToken, user) => set({ token, refreshToken, user }),
      setTokens: (token, refreshToken) =>
        set((state) => {
          const role = roleFromToken(token);
          return {
            token,
            refreshToken,
            user: state.user && role ? { ...state.user, role } : state.user,
          };
        }),
      clearAuth: () => set({ token: null, refreshToken: null, user: null }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: 'charge-auth',
      version: 2,
      partialize: ({ token, refreshToken, user }): PersistedAuth => ({ token, refreshToken, user }),
      migrate: migrateAuth,
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === 'charge-auth') {
      void useAuthStore.persist.rehydrate();
    }
  });
}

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
