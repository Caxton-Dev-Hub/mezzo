'use client';

import Link from 'next/link';
import { User, Wallet as WalletIcon } from 'lucide-react';
import { useAuthStore } from '../../lib/auth-store';
import { useLogout } from '../../hooks/use-logout';
import { Wordmark } from './wordmark';
import { Button } from '../ui/button';
import { NotificationCenter } from '../notifications/notification-center';
import { ConnectWalletButton } from '../stellar/connect-wallet-button';
import { PoweredBy } from './powered-by';
import { MobileNav } from './mobile-nav';

export function AppShell({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line-soft bg-ink/75 shadow-hairline backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" aria-label="Mezzo home">
            <Wordmark />
          </Link>
          <div className="flex items-center gap-3 sm:gap-4">
            <ConnectWalletButton className="hidden sm:flex" />
            {status === 'authenticated' ? (
              <Link
                href="/wallet"
                aria-label="Wallet"
                className="hidden rounded-full p-2 text-fog hover:text-vellum md:block"
              >
                <WalletIcon className="h-5 w-5" />
              </Link>
            ) : null}
            {user?.role === 'ARBITER' || user?.role === 'ADMIN' ? (
              <Link href="/admin" className="hidden text-sm text-fog hover:text-vellum md:block">
                Arbiter
              </Link>
            ) : null}
            {status === 'authenticated' ? <NotificationCenter /> : null}
            {status === 'pending' ? (
              <span className="h-9 w-9 animate-pulse rounded-full bg-surface-2" />
            ) : status === 'authenticated' && user ? (
              <Link
                href="/profile"
                aria-label="Profile"
                className="hidden rounded-full p-2 text-fog hover:text-vellum md:block"
              >
                <User className="h-5 w-5" />
              </Link>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => logout.mutate()}
              loading={logout.isPending}
              className="hidden md:flex"
            >
              Sign out
            </Button>
            <MobileNav />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 sm:px-8 sm:py-12">
        {children}
      </main>
      <footer className="border-t border-line-soft">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <ConnectWalletButton className="sm:hidden" />
          <PoweredBy className="ml-auto" />
        </div>
      </footer>
    </div>
  );
}
