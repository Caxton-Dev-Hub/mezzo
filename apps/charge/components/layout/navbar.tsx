'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { ButtonLink } from '@/components/ui/button';

interface NavItem {
  href: string;
  label: string;
}

function useNavItems(): NavItem[] {
  const { isStaff, isAdmin } = useAuth();
  const items: NavItem[] = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/browse', label: 'Rent' },
    { href: '/charging', label: 'Charge' },
    { href: '/wallet', label: 'Wallet' },
  ];
  if (isStaff) {
    items.push({ href: '/staff', label: 'Staff' });
  }
  if (isAdmin) {
    items.push({ href: '/admin', label: 'Admin' });
  }
  return items;
}

function isActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') {
    return pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, hasHydrated, logout } = useAuth();
  const items = useNavItems();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }
    const handleClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    logout();
    queryClient.clear();
    router.push('/');
  };

  const initial = user?.email.charAt(0).toUpperCase() ?? '';

  return (
    <nav className="sticky top-0 z-50 border-b border-line/80 bg-ink/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href={isAuthenticated ? '/dashboard' : '/'}
          className="flex shrink-0 items-center gap-2.5 transition-opacity hover:opacity-80"
        >
          <Image src="/mezzo-mark.svg" alt="" width={28} height={28} priority />
          <span className="font-display text-xl leading-none">
            Mezzo <span className="italic text-mint">Charge</span>
          </span>
        </Link>

        {isAuthenticated ? (
          <>
            <div className="hidden items-center gap-1 md:flex">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive(pathname, item.href)
                      ? 'bg-surface text-vellum shadow-hairline'
                      : 'text-fog hover:bg-ink-2 hover:text-vellum',
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div ref={menuRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 shadow-hairline transition-colors hover:border-line-strong"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-mint/10 text-xs font-semibold text-mint-deep">
                    {initial}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-fog" />
                </button>
                {menuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 animate-scale-in overflow-hidden rounded-xl border border-line bg-surface shadow-float"
                  >
                    <div className="border-b border-line-soft px-4 py-3">
                      <p className="truncate text-sm font-medium">{user?.email}</p>
                      <p className="text-xs capitalize text-mute">{user?.role.toLowerCase()}</p>
                    </div>
                    <Link
                      href="/profile"
                      role="menuitem"
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-fog hover:bg-ink-2 hover:text-vellum"
                    >
                      <UserRound className="h-4 w-4" />
                      Profile
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-danger hover:bg-danger/5"
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setMobileOpen((open) => !open)}
                className="rounded-lg p-2 text-fog transition-colors hover:bg-ink-2 hover:text-vellum md:hidden"
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </>
        ) : hasHydrated ? (
          <div className="flex items-center gap-2">
            <ButtonLink href="/login" variant="ghost" size="sm">
              Log in
            </ButtonLink>
            <ButtonLink href="/register" size="sm">
              Get started
            </ButtonLink>
          </div>
        ) : null}
      </div>

      {isAuthenticated && mobileOpen ? (
        <div className="animate-fade-in border-t border-line bg-ink px-4 pb-4 pt-2 md:hidden">
          <div className="mb-2 flex items-center gap-3 px-2 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mint/10 text-sm font-semibold text-mint-deep">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user?.email}</p>
              <p className="text-xs capitalize text-mute">{user?.role.toLowerCase()}</p>
            </div>
          </div>
          {[...items, { href: '/profile', label: 'Profile' }].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item.href) ? 'page' : undefined}
              className={cn(
                'block rounded-lg px-3 py-2.5 text-sm font-medium',
                isActive(pathname, item.href) ? 'bg-surface text-vellum shadow-hairline' : 'text-fog',
              )}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-danger hover:bg-danger/5"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      ) : null}
    </nav>
  );
}
