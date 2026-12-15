'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, ChevronRight, Crown, Search, Users } from 'lucide-react';
import { ROLE_TONE } from '@/components/admin/role-tone';
import { AuthGuard } from '@/components/auth-guard';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRows } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { queryKeys } from '@/hooks/queries';
import { getUsers, type UserListResponse, type UserRole } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { errorMessage, formatDate, titleCase } from '@/lib/utils';

const ManageUserModal = dynamic(
  () => import('@/components/admin/manage-user-modal').then((mod) => mod.ManageUserModal),
  { ssr: false },
);

type RoleFilter = 'ALL' | UserRole;

const FILTERS: RoleFilter[] = ['ALL', 'USER', 'STAFF', 'ADMIN', 'ARBITER'];

function UsersContent() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RoleFilter>('ALL');
  const [managingId, setManagingId] = useState<string | null>(null);
  const query = useQuery({ queryKey: queryKeys.users, queryFn: getUsers });

  const all = query.data ?? [];
  const term = search.trim().toLowerCase();
  const visible = all
    .filter((user) => filter === 'ALL' || user.role === filter)
    .filter((user) => !term || user.email.toLowerCase().includes(term) || (user.nickname ?? '').toLowerCase().includes(term))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const managing: UserListResponse | undefined = all.find((user) => user.id === managingId);

  return (
    <>
      <PageHeader eyebrow="Admin" title="Users" description="Accounts, roles and access across Mezzo Charge." />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={FILTERS.map((value) => ({
            value,
            label: value === 'ALL' ? 'All' : titleCase(value),
            count: query.data ? (value === 'ALL' ? all.length : all.filter((user) => user.role === value).length) : undefined,
          }))}
        />
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search email or nickname"
            aria-label="Search users"
            className="pl-9"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <CardBody>
            <SkeletonRows rows={8} />
          </CardBody>
        ) : query.isError ? (
          <CardBody>
            <Alert
              tone="danger"
              title="Could not load users"
              action={
                <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
                  Retry
                </Button>
              }
            >
              {errorMessage(query.error, 'Try again in a moment.')}
            </Alert>
          </CardBody>
        ) : visible.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No users match" description="Try another search or role." />
        ) : (
          <ul className="divide-y divide-line-soft">
            {visible.map((user) => (
              <li key={user.id}>
                <button
                  type="button"
                  onClick={() => setManagingId(user.id)}
                  className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-2/60"
                >
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={user.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink-2 text-sm font-medium uppercase text-fog">
                      {(user.nickname ?? user.email).slice(0, 2)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{user.nickname ?? user.email}</span>
                      {user.emailVerified ? <BadgeCheck className="h-4 w-4 shrink-0 text-mint" aria-label="Email verified" /> : null}
                      {user.isPremium ? <Crown className="h-4 w-4 shrink-0 text-seller" aria-label="Premium" /> : null}
                    </span>
                    <span className="block truncate text-sm text-fog">
                      {user.nickname ? `${user.email} · ` : ''}Joined {formatDate(user.createdAt)}
                    </span>
                  </span>
                  {user.id === me?.id ? <Badge tone="neutral">You</Badge> : null}
                  <Badge tone={ROLE_TONE[user.role]}>{titleCase(user.role)}</Badge>
                  <ChevronRight className="h-4 w-4 text-mute" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {managing ? (
        <ManageUserModal
          key={managing.id}
          user={managing}
          isSelf={managing.id === me?.id}
          onClose={() => setManagingId(null)}
        />
      ) : null}
    </>
  );
}

export default function AdminUsersPage() {
  return (
    <AuthGuard require="admin">
      <UsersContent />
    </AuthGuard>
  );
}
