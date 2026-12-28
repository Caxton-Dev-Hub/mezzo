'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Users } from 'lucide-react';
import { StaffCashModal } from '@/components/admin/staff-cash-modal';
import { AuthGuard } from '@/components/auth-guard';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRows } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { queryKeys } from '@/hooks/queries';
import { getStaffCashList } from '@/lib/api-client';
import { formatKobo } from '@/lib/money';
import { errorMessage } from '@/lib/utils';

function StaffCashContent() {
  const [managingId, setManagingId] = useState<string | null>(null);
  const query = useQuery({ queryKey: queryKeys.staffCash, queryFn: getStaffCashList });
  const staff = query.data ?? [];
  const managing = staff.find((item) => item.staffId === managingId);
  const totalHeld = staff.reduce((total, item) => total + item.held.amount, 0);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Staff cash"
        description="Credit staff from your own wallet in Finance. Top-ups they sell come out of theirs, and they owe you the cash."
      />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard
          label="Held by staff"
          value={formatKobo(totalHeld)}
          icon={<Banknote className="h-4 w-4" />}
          loading={query.isLoading}
        />
        <StatCard
          label="Staff holding cash"
          value={staff.filter((item) => item.held.amount > 0).length}
          icon={<Users className="h-4 w-4" />}
          loading={query.isLoading}
        />
      </div>

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <CardBody>
            <SkeletonRows rows={5} />
          </CardBody>
        ) : query.isError ? (
          <CardBody>
            <Alert
              tone="danger"
              title="Could not load staff cash"
              action={
                <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
                  Retry
                </Button>
              }
            >
              {errorMessage(query.error, 'Try again in a moment.')}
            </Alert>
          </CardBody>
        ) : staff.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No staff yet"
            description="Give someone the staff role to let them take cash."
          />
        ) : (
          <ul className="divide-y divide-line-soft">
            {staff.map((item) => (
              <li key={item.staffId} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <p className="truncate font-medium">{item.email}</p>
                  <p className="text-sm text-fog">
                    {formatKobo(item.available.amount)} left to sell · owes {formatKobo(item.owed.amount)} in total
                  </p>
                </div>
                <Badge className="mr-auto sm:mr-0" tone={item.held.amount > 0 ? 'amber' : 'neutral'}>{formatKobo(item.held.amount)} held</Badge>
                <Button size="sm" variant="secondary" onClick={() => setManagingId(item.staffId)}>
                  Manage
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {managing ? <StaffCashModal key={managing.staffId} staff={managing} onClose={() => setManagingId(null)} /> : null}
    </>
  );
}

export default function StaffCashPage() {
  return (
    <AuthGuard require="admin">
      <StaffCashContent />
    </AuthGuard>
  );
}
