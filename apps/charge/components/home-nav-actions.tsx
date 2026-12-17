'use client';

import { ButtonLink } from './ui/button';
import { useAuth } from '@/lib/auth';

export function HomeNavActions() {
  const { isAuthenticated, hasHydrated } = useAuth();

  if (hasHydrated && isAuthenticated) {
    return (
      <ButtonLink href="/dashboard" size="sm">
        Open dashboard
      </ButtonLink>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <ButtonLink href="/login" variant="ghost" size="sm">
        Log in
      </ButtonLink>
      <ButtonLink href="/register" size="sm">
        Get started
      </ButtonLink>
    </div>
  );
}
