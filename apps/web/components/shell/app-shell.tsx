'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '../../lib/auth-store';
import { useLogout } from '../../hooks/use-logout';
import { cn } from '../../lib/utils';
import { Wordmark } from './wordmark';
import { Button } from '../ui/button';
import { NotificationCenter } from '../notifications/notification-center';
import { ConnectWalletButton } from '../stellar/connect-wallet-button';
import { Avatar } from '../profile/avatar';
import { PoweredBy } from './powered-by';
import { MobileNav } from './mobile-nav';
import { isNavItemActive, navItemsFor } from './nav-items';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const authenticated = status === 'authenticated' && user !== null;
  const navItems = navItemsFor(user?.role);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line-soft bg-ink/80 shadow-hairline backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-5 sm:px-8">
          <Link
            href={authenticated ? '/dashboard' : '/'}
            aria-label="Mezzo home"
            className="shrink-0"
          >
            <Wordmark />
          </Link>

          {authenticated ? (
            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = isNavItemActive(item, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'rounded-full px-3.5 py-1.5 text-sm transition-colors',
                      active
                        ? 'bg-surface text-vellum shadow-hairline ring-1 ring-line-soft'
                        : 'text-fog hover:bg-surface-2/70 hover:text-vellum',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          ) : null}

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ConnectWalletButton className="hidden lg:flex" />
            {authenticated ? <NotificationCenter /> : null}
            {status === 'pending' ? (
              <span className="hidden h-9 w-9 animate-pulse rounded-full bg-surface-2 md:block" />
            ) : authenticated ? (
              <Link
                href="/profile"
                aria-label="Profile"
                aria-current={pathname === '/profile' ? 'page' : undefined}
                className="hidden rounded-full ring-offset-2 ring-offset-ink transition-shadow hover:ring-2 hover:ring-line-strong md:block"
              >
                <Avatar url={user.avatarUrl} name={user.email} size="sm" />
              </Link>
            ) : null}
            {authenticated ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => logout.mutate()}
                loading={logout.isPending}
                className="hidden md:flex"
              >
                Sign out
              </Button>
            ) : null}
            <MobileNav />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:px-8 sm:py-12">{children}</main>
      <footer className="border-t border-line-soft">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <p className="text-[12px] text-mute">© {new Date().getFullYear()} Mezzo</p>
          <PoweredBy />
        </div>
      </footer>
    </div>
  );
}
