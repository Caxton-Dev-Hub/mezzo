'use client';

import { Menu, X, User, Wallet as WalletIcon, Shield } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuthStore } from '../../lib/auth-store';
import { useLogout } from '../../hooks/use-logout';
import { Button } from '../ui/button';

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();

  const handleClose = () => setOpen(false);

  const handleLogout = () => {
    logout.mutate();
    handleClose();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="rounded-full p-2 text-fog hover:text-vellum md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-50 bg-ink/80 backdrop-blur-sm md:hidden"
            onClick={handleClose}
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[280px] transform border-l border-line-soft bg-surface shadow-float transition-transform duration-300 md:hidden">
            <div className="flex h-16 items-center justify-between border-b border-line-soft px-5">
              <span className="text-sm text-vellum">Menu</span>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close menu"
                className="rounded-full p-2 text-mute hover:text-vellum"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-col gap-1 p-4">
              {status === 'authenticated' && user ? (
                <>
                  <Link
                    href="/profile"
                    onClick={handleClose}
                    className="flex items-center gap-3 rounded-lg px-4 py-3 text-fog transition-colors hover:bg-surface-2 hover:text-vellum"
                  >
                    <User className="h-5 w-5" />
                    <span>Profile</span>
                  </Link>
                  <Link
                    href="/wallet"
                    onClick={handleClose}
                    className="flex items-center gap-3 rounded-lg px-4 py-3 text-fog transition-colors hover:bg-surface-2 hover:text-vellum"
                  >
                    <WalletIcon className="h-5 w-5" />
                    <span>Wallet</span>
                  </Link>
                  {(user.role === 'ARBITER' || user.role === 'ADMIN') && (
                    <Link
                      href="/admin"
                      onClick={handleClose}
                      className="flex items-center gap-3 rounded-lg px-4 py-3 text-fog transition-colors hover:bg-surface-2 hover:text-vellum"
                    >
                      <Shield className="h-5 w-5" />
                      <span>Arbiter</span>
                    </Link>
                  )}
                  <div className="my-2 border-t border-line-soft" />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleLogout}
                    loading={logout.isPending}
                    className="w-full justify-start"
                  >
                    Sign out
                  </Button>
                </>
              ) : null}
            </nav>
          </div>
        </>
      )}
    </>
  );
}
