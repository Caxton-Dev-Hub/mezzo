'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { loginPath } from '@/lib/redirect';
import { PageSkeleton } from './ui/skeleton';

interface AuthGuardProps {
  children: ReactNode;
  require?: 'staff' | 'admin';
}

export function AuthGuard({ children, require }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isAdmin, isStaff, hasHydrated } = useAuth();

  const allowed = require === 'admin' ? isAdmin : require === 'staff' ? isStaff : true;

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    if (!isAuthenticated) {
      router.replace(loginPath(pathname));
    } else if (!allowed) {
      router.replace('/dashboard');
    }
  }, [hasHydrated, isAuthenticated, allowed, pathname, router]);

  if (!hasHydrated || !isAuthenticated || !allowed) {
    return <PageSkeleton />;
  }

  return <>{children}</>;
}
