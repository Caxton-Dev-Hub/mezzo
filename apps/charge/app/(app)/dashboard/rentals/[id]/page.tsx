'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, CalendarCheck2, MapPin, SearchX, Store, Timer } from 'lucide-react';
import { ChargeBreakdown } from '@/components/charge-breakdown';
import { RentalActions } from '@/components/rental-actions';
import { RentalStatusBadge } from '@/components/rental-status-badge';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageSkeleton } from '@/components/ui/skeleton';
import { queryKeys, useShopDirectory } from '@/hooks/queries';
import { useNow } from '@/hooks/use-now';
import { ApiError, getRental } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { rentalTimeline } from '@/lib/rental';
import { cn, formatDateTime, formatDuration, shortRef } from '@/lib/utils';

export default function RentalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const now = useNow(15_000);
  const { isStaff } = useAuth();
  const { shopName, shopLocation } = useShopDirectory();
  const { data: rental, isLoading, error } = useQuery({
    queryKey: queryKeys.rental(id),
    queryFn: () => getRental(id),
  });

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (!rental) {
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 400);
    return (
      <Card>
        <EmptyState
          icon={<SearchX className="h-6 w-6" />}
          title={notFound ? 'Rental not found' : 'Could not load this rental'}
          description={notFound ? 'It may belong to another account, or the link is incorrect.' : 'Please try again shortly.'}
          action={<ButtonLink href="/dashboard">Back to dashboard</ButtonLink>}
        />
      </Card>
    );
  }

  const timeline = rentalTimeline(rental, now);
  const location = shopLocation(rental.shopId);

  return (
    <>
      <ButtonLink href={isStaff ? '/staff' : '/dashboard'} variant="ghost" size="sm" className="-ml-3 mb-4">
        <ArrowLeft className="h-4 w-4" />
        Back
      </ButtonLink>

      <header className="mb-8 flex animate-rise-in flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.16em] text-mute">
            Rental #{shortRef(rental.id)}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl">
            {timeline.isOpen ? (timeline.isOverdue ? 'Overdue' : 'In progress') : 'Rental summary'}
          </h1>
        </div>
        <RentalStatusBadge status={rental.status} />
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {timeline.isOpen ? (
            <Card
              className={cn(
                'animate-rise-in overflow-hidden',
                timeline.isOverdue ? 'border-seller/30' : 'border-mint/25',
              )}
            >
              <div className={cn('p-6', timeline.isOverdue ? 'bg-seller/5' : 'bg-mint/5')}>
                <p className="flex items-center gap-2 text-sm text-fog">
                  <Timer className="h-4 w-4" />
                  {timeline.isOverdue ? 'Overdue by' : 'Time remaining'}
                </p>
                <p
                  className={cn(
                    'mt-1 font-display text-5xl tabular',
                    timeline.isOverdue ? 'text-seller-deep' : 'text-mint-deep',
                  )}
                >
                  {formatDuration(timeline.isOverdue ? timeline.overdueMs : timeline.remainingMs)}
                </p>
                <div className="mt-5 h-2 overflow-hidden rounded-full bg-surface">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-700', timeline.isOverdue ? 'bg-seller' : 'bg-mint')}
                    style={{ width: `${Math.round(timeline.progress * 100)}%` }}
                  />
                </div>
                {timeline.isOverdue ? (
                  <p className="mt-3 text-sm text-seller-deep">
                    Hourly overdue charges are being added. Return the powerbank to any shop to stop them.
                  </p>
                ) : null}
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {[
                  { icon: Store, label: 'Rented from', value: shopName(rental.shopId) },
                  ...(location ? [{ icon: MapPin, label: 'Location', value: location }] : []),
                  { icon: CalendarClock, label: 'Started', value: formatDateTime(rental.startedAt) },
                  { icon: Timer, label: 'Due back', value: formatDateTime(rental.dueAt) },
                  ...(rental.returnedAt
                    ? [{ icon: CalendarCheck2, label: 'Returned', value: formatDateTime(rental.returnedAt) }]
                    : []),
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-2 text-fog">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wider text-mute">{label}</dt>
                      <dd className="mt-0.5 font-medium">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>

          <ChargeBreakdown
            baseAmount={rental.baseChargeAmount}
            totalAmount={rental.totalChargedAmount}
            currency={rental.totalChargedCurrency}
          />
        </div>

        <aside className="space-y-6">
          {isStaff ? (
            <Card>
              <CardHeader title="Staff actions" />
              <CardBody>
                {timeline.isOpen || rental.status === 'UNRETURNED' ? (
                  <RentalActions rental={rental} />
                ) : (
                  <p className="text-sm text-fog">This rental is closed. No actions are needed.</p>
                )}
              </CardBody>
            </Card>
          ) : timeline.isOpen ? (
            <Card>
              <CardHeader title="Returning it" />
              <CardBody className="space-y-3 text-sm text-fog">
                <p>Bring the powerbank to any Mezzo Charge partner shop.</p>
                <p>A staff member will check it in and your rental closes immediately. You will see it here.</p>
              </CardBody>
            </Card>
          ) : null}
          <Card className="bg-surface-2">
            <CardHeader title="Need help?" />
            <CardBody className="text-sm text-fog">
              Speak to the staff at any partner shop and quote rental{' '}
              <span className="font-mono text-vellum">#{shortRef(rental.id)}</span>.
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
