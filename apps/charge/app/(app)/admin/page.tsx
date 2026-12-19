'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlarmClock, PackageX, ShieldCheck } from 'lucide-react';
import { VerificationRow } from '@/components/admin/verification-row';
import { RentalActions } from '@/components/rental-actions';
import { RentalCard } from '@/components/rental-card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonCard } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { Tabs } from '@/components/ui/tabs';
import { Alert } from '@/components/ui/alert';
import { queryKeys, useRentals } from '@/hooks/queries';
import { getVerifications, type VerificationStatus } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/utils';

type Tab = 'verifications' | 'overdue' | 'unreturned';

function ListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {[0, 1, 2].map((key) => (
        <SkeletonCard key={key} lines={2} />
      ))}
    </div>
  );
}

function Verifications() {
  const [status, setStatus] = useState<VerificationStatus>('PENDING');
  const query = useQuery({
    queryKey: queryKeys.verifications(status),
    queryFn: () => getVerifications(status),
  });

  return (
    <div className="space-y-4">
      <Tabs
        value={status}
        onChange={setStatus}
        items={[
          { value: 'PENDING', label: 'Pending' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'REJECTED', label: 'Rejected' },
        ]}
      />
      {query.isLoading ? (
        <ListSkeleton />
      ) : query.isError ? (
        <Alert tone="danger" title="Could not load verifications">
          {errorMessage(query.error, 'Try again in a moment.')}
        </Alert>
      ) : query.data && query.data.length > 0 ? (
        <div className="stagger space-y-3">
          {query.data.map((verification) => (
            <VerificationRow key={verification.id} verification={verification} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title={status === 'PENDING' ? 'All caught up' : `No ${status.toLowerCase()} verifications`}
          description={status === 'PENDING' ? 'New ID submissions will show up here for review.' : undefined}
        />
      )}
    </div>
  );
}

export default function AdminOperationsPage() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>(isAdmin ? 'verifications' : 'overdue');
  const rentals = useRentals();
  const pending = useQuery({
    queryKey: queryKeys.verifications('PENDING'),
    queryFn: () => getVerifications('PENDING'),
    enabled: isAdmin,
  });

  const all = rentals.data?.rentals ?? [];
  const overdue = all.filter((rental) => rental.status === 'OVERDUE');
  const unreturned = all.filter((rental) => rental.status === 'UNRETURNED');
  const shown = tab === 'overdue' ? overdue : unreturned;

  const tabs: Array<{ value: Tab; label: string; count?: number }> = [
    ...(isAdmin ? [{ value: 'verifications' as const, label: 'Verifications', count: pending.data?.length }] : []),
    { value: 'overdue', label: 'Overdue', count: rentals.data ? overdue.length : undefined },
    { value: 'unreturned', label: 'Unreturned', count: rentals.data ? unreturned.length : undefined },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Operations"
        description="Review ID verifications and chase rentals that have not come back."
      />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {isAdmin ? (
          <StatCard label="Pending verifications" value={pending.data?.length ?? 0} loading={pending.isLoading} icon={<ShieldCheck className="h-4 w-4" />} />
        ) : null}
        <StatCard label="Overdue rentals" value={overdue.length} loading={rentals.isLoading} icon={<AlarmClock className="h-4 w-4" />} />
        <StatCard label="Unreturned rentals" value={unreturned.length} loading={rentals.isLoading} icon={<PackageX className="h-4 w-4" />} />
      </div>

      <Tabs className="mb-6" value={tab} onChange={setTab} items={tabs} />

      {tab === 'verifications' ? (
        <Verifications />
      ) : rentals.isLoading ? (
        <ListSkeleton />
      ) : rentals.isError ? (
        <Alert tone="danger" title="Could not load rentals">
          {errorMessage(rentals.error, 'Try again in a moment.')}
        </Alert>
      ) : shown.length > 0 ? (
        <div className="stagger space-y-3">
          {shown.map((rental) => (
            <RentalCard key={rental.id} rental={rental} action={<RentalActions rental={rental} compact />} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={tab === 'overdue' ? <AlarmClock className="h-6 w-6" /> : <PackageX className="h-6 w-6" />}
          title={tab === 'overdue' ? 'Nothing overdue' : 'Nothing unreturned'}
          description={
            tab === 'overdue'
              ? 'Rentals past their due time appear here so staff can follow up.'
              : 'Rentals marked unreturned appear here until a replacement is charged.'
          }
        />
      )}
    </>
  );
}
