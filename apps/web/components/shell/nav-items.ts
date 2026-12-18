import { LayoutGrid, Scale, Wallet, type LucideIcon } from 'lucide-react';
import type { UserRole } from '@mezzo/shared-types';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  matches: readonly string[];
}

const DASHBOARD: NavItem = {
  href: '/dashboard',
  label: 'Escrows',
  icon: LayoutGrid,
  matches: ['/dashboard', '/escrow', '/disputes'],
};

const WALLET: NavItem = { href: '/wallet', label: 'Wallet', icon: Wallet, matches: ['/wallet'] };

const ARBITER: NavItem = { href: '/admin', label: 'Arbiter', icon: Scale, matches: ['/admin'] };

export function navItemsFor(role: UserRole | undefined): NavItem[] {
  return role === 'ARBITER' || role === 'ADMIN'
    ? [DASHBOARD, WALLET, ARBITER]
    : [DASHBOARD, WALLET];
}

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  return item.matches.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
