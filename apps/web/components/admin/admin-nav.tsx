'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '../../lib/utils';

interface AdminNavProps {
  isAdmin: boolean;
}

const ARBITER_LINKS = [{ href: '/admin', label: 'Disputes' }];

const ADMIN_LINKS = [
  { href: '/admin/escrows', label: 'Escrows' },
  { href: '/admin/at-risk', label: 'Needs attention' },
  { href: '/admin/payments', label: 'Money' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/waitlist', label: 'Waitlist' },
  { href: '/admin/kyc', label: 'KYC' },
  { href: '/admin/ledger', label: 'Ledger' },
  { href: '/admin/audit', label: 'Audit' },
  { href: '/admin/settings', label: 'Settings' },
];

export function AdminNav({ isAdmin }: AdminNavProps) {
  const pathname = usePathname();
  const links = isAdmin ? [...ARBITER_LINKS, ...ADMIN_LINKS] : ARBITER_LINKS;

  return (
    <nav
      aria-label="Arbiter console"
      className="-mx-5 mb-8 flex gap-1 overflow-x-auto border-b border-line-soft px-5 pb-3 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {links.map((link) => {
        const active =
          link.href === '/admin'
            ? pathname === '/admin' || pathname.startsWith('/admin/disputes')
            : pathname.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] transition-colors',
              active
                ? 'bg-surface font-medium text-vellum shadow-hairline ring-1 ring-line-soft'
                : 'text-mute hover:bg-surface-2/70 hover:text-vellum',
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
