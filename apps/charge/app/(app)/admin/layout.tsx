import type { ReactNode } from 'react';
import { AuthGuard } from '@/components/auth-guard';
import { AdminNav } from '@/components/admin/admin-nav';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard require="staff">
      <AdminNav />
      {children}
    </AuthGuard>
  );
}
