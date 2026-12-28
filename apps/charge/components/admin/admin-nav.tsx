'use client';

import { usePathname } from 'next/navigation';
import { Tabs } from '@/components/ui/tabs';
import { useAuth } from '@/lib/auth';

type AdminSection = 'operations' | 'finance' | 'powerbanks' | 'unreturned' | 'accessories' | 'shops' | 'staff-cash' | 'users';

const SECTIONS: Array<{ value: AdminSection; label: string; href: string; adminOnly: boolean }> = [
  { value: 'operations', label: 'Operations', href: '/admin', adminOnly: false },
  { value: 'finance', label: 'Finance', href: '/admin/dashboard', adminOnly: true },
  { value: 'powerbanks', label: 'Powerbanks', href: '/admin/powerbanks', adminOnly: false },
  { value: 'unreturned', label: 'Unreturned', href: '/admin/unreturned', adminOnly: true },
  { value: 'accessories', label: 'Accessories', href: '/admin/accessories', adminOnly: true },
  { value: 'shops', label: 'Shops & staff', href: '/admin/shops', adminOnly: true },
  { value: 'staff-cash', label: 'Staff cash', href: '/admin/staff-cash', adminOnly: true },
  { value: 'users', label: 'Users', href: '/admin/users', adminOnly: true },
];

function sectionFor(pathname: string): AdminSection {
  const match = [...SECTIONS].reverse().find((section) => section.href !== '/admin' && pathname.startsWith(section.href));
  return match?.value ?? 'operations';
}

export function AdminNav() {
  const pathname = usePathname();
  const { isAdmin } = useAuth();
  const items = SECTIONS.filter((section) => isAdmin || !section.adminOnly);

  if (items.length < 2) {
    return null;
  }

  return <Tabs className="mb-8" items={items} value={sectionFor(pathname)} />;
}
