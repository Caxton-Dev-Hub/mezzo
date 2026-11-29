'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

interface AuthGuardProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  requireStaff?: boolean;
}

export function AuthGuard({ children, requireAdmin, requireStaff }: AuthGuardProps) {
  const router = useRouter();
  const { isAuthenticated, isAdmin, isStaff, hasHydrated } = useAuth();

  useEffect(() => {
    // Wait for hydration before checking auth
    if (!hasHydrated) {
      return;
    }

    if (!isAuthenticated) {
      router.push('/login');
      return;
    }

    if (requireAdmin && !isAdmin) {
      router.push('/dashboard');
      return;
    }

    if (requireStaff && !isStaff) {
      router.push('/dashboard');
      return;
    }
  }, [hasHydrated, isAuthenticated, isAdmin, isStaff, requireAdmin, requireStaff, router]);

  // Show loading while hydrating
  if (!hasHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-mint"></div>
          <p className="mt-4 text-fog">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (requireAdmin && !isAdmin) {
    return null;
  }

  if (requireStaff && !isStaff) {
    return null;
  }

  return <>{children}</>;
}
