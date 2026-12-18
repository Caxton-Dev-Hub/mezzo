'use client';

import { Menu, X, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuthStore } from '../../lib/auth-store';
import { useLogout } from '../../hooks/use-logout';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { useBodyScrollLock } from '../ui/modal';
import { ConnectWalletButton } from '../stellar/connect-wallet-button';
import { Avatar } from '../profile/avatar';
import { isNavItemActive, navItemsFor } from './nav-items';

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();

  useBodyScrollLock(open);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (status !== 'authenticated' || !user) {
    return null;
  }

  const links = [
    ...navItemsFor(user.role),
    { href: '/profile', label: 'Profile', icon: User, matches: ['/profile'] },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className="rounded-full p-2 text-fog transition-colors hover:bg-surface-2 hover:text-vellum lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {open
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="fixed inset-0 z-50 lg:hidden"
            >
              <div
                className="absolute inset-0 bg-vellum/25 backdrop-blur-sm"
                onClick={() => setOpen(false)}
              />
              <div className="absolute inset-y-0 right-0 flex w-[min(300px,85vw)] flex-col border-l border-line-soft bg-surface shadow-float">
                <div className="flex h-16 items-center justify-between border-b border-line-soft px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar url={user.avatarUrl} name={user.email} size="sm" />
                    <span className="truncate text-sm text-vellum">{user.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close menu"
                    className="rounded-full p-2 text-mute transition-colors hover:bg-surface-2 hover:text-vellum"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav aria-label="Mobile" className="flex flex-col gap-1 p-3">
                  {links.map((item) => {
                    const active = isNavItemActive(item, pathname);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition-colors',
                          active
                            ? 'bg-mint/8 font-medium text-mint-deep'
                            : 'text-fog hover:bg-surface-2 hover:text-vellum',
                        )}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>

                <div className="mt-auto space-y-3 border-t border-line-soft p-4">
                  <ConnectWalletButton className="w-full justify-center" />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      logout.mutate();
                      setOpen(false);
                    }}
                    loading={logout.isPending}
                    className="w-full"
                  >
                    Sign out
                  </Button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
