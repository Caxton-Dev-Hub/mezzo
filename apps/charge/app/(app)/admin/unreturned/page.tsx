'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BatteryWarning, UserRound, UserRoundPlus } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { CustomerRecordPanel } from '@/components/customer-record-panel';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRows } from '@/components/ui/skeleton';
import { queryKeys, useShops } from '@/hooks/queries';
import { getUnreturnedRentals } from '@/lib/api-client';
import { errorMessage, formatDate } from '@/lib/utils';

function UnreturnedContent() {
  const { data: shops = [] } = useShops();
  const [viewing, setViewing] = useState<{ id: string; email: string } | null>(null);
  const query = useQuery({ queryKey: queryKeys.unreturnedRentals, queryFn: getUnreturnedRentals });

  const shopLabel = (shopId: string) => shops.find((shop) => shop.id === shopId)?.name ?? 'Unknown shop';
  const items = query.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Recovery"
        title="Unreturned powerbanks"
        description="Units that never came back, with the customer and the person who referred them."
      />

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <CardBody>
            <SkeletonRows rows={6} />
          </CardBody>
        ) : query.isError ? (
          <CardBody>
            <Alert
              tone="danger"
              title="Could not load unreturned powerbanks"
              action={
                <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
                  Retry
                </Button>
              }
            >
              {errorMessage(query.error, 'Try again in a moment.')}
            </Alert>
          </CardBody>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<BatteryWarning className="h-6 w-6" />}
            title="Every powerbank is accounted for"
            description="Rentals marked unreturned will show up here."
          />
        ) : (
          <ul className="stagger divide-y divide-line-soft">
            {items.map((item) => (
              <li key={item.rentalId} className="flex flex-wrap items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-2/60">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/10 font-display text-lg text-danger">
                  {item.powerbankNumber ?? '?'}
                </div>
                <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0 space-y-1">
                  <p className="font-medium">
                    Powerbank #{item.powerbankNumber ?? '?'}{' '}
                    <span className="text-sm font-normal text-fog">
                      · {shopLabel(item.shopId)} · due {formatDate(item.dueAt)}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5 text-sm text-fog">
                    <UserRound className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 truncate">{item.customer?.email ?? 'Unknown customer'}</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-sm">
                    <UserRoundPlus className="h-3.5 w-3.5 shrink-0 text-fog" />
                    {item.referredBy ? (
                      <span className="min-w-0 truncate">
                        Referred by <span className="font-medium">{item.referredBy.email}</span>
                      </span>
                    ) : (
                      <Badge tone="neutral">No referrer</Badge>
                    )}
                  </p>
                </div>
                {item.customer ? (
                  <Button size="sm" variant="secondary" onClick={() => setViewing(item.customer)}>
                    View customer
                  </Button>
                ) : null}
                <ButtonLink href={`/dashboard/rentals/${item.rentalId}`} size="sm" variant="secondary">
                  View rental
                </ButtonLink>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {viewing ? (
        <Modal open onClose={() => setViewing(null)} size="lg" title="Customer details" description={viewing.email}>
          <CustomerRecordPanel userId={viewing.id} />
        </Modal>
      ) : null}
    </>
  );
}

export default function UnreturnedPage() {
  return (
    <AuthGuard require="admin">
      <UnreturnedContent />
    </AuthGuard>
  );
}
