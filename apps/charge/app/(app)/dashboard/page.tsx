'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BatteryCharging, History, IdCard, Phone, Plus, QrCode, Wallet, Zap } from 'lucide-react';
import { RentalCard } from '@/components/rental-card';
import { WalletBalanceChip } from '@/components/wallet-balance-chip';
import { LazyAddFundsModal } from '@/components/lazy';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton';
import { usePricing, useRentals } from '@/hooks/queries';
import { useAuth } from '@/lib/auth';
import { formatKobo } from '@/lib/money';
import { isOpenRental } from '@/lib/rental';
import { formatHours } from '@/lib/utils';

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

const ONBOARDING = [
  { icon: Phone, title: 'Verify your phone', body: 'You will be asked for a one-time code at your first rental.' },
  { icon: IdCard, title: 'Complete your verification', body: 'Head to any Mezzo Charge shop and our staff will verify you.' },
  { icon: Wallet, title: 'Fund your wallet', body: 'Rentals are paid from your Mezzo wallet balance.', href: '/wallet' },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const isStaffMember = user?.role === 'STAFF';
  const [fundsOpen, setFundsOpen] = useState(false);
  const rentals = useRentals();
  const pricing = usePricing();

  const all = rentals.data?.rentals ?? [];
  const active = all.filter(isOpenRental);
  const history = all.filter((rental) => !isOpenRental(rental)).slice(0, 6);
  const isNewCustomer = rentals.isSuccess && all.length === 0;
  const name = user?.email.split('@')[0] ?? '';

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={
          <>
            {greeting()}, <span className="italic">{name}</span>
          </>
        }
        description={
          active.length > 0
            ? `You have ${active.length} powerbank${active.length === 1 ? '' : 's'} out right now.`
            : 'Your rentals, balance and history at a glance.'
        }
        actions={<WalletBalanceChip />}
      />

      {rentals.isError ? (
        <Alert
          tone="danger"
          className="mb-6"
          title="We couldn't load your rentals"
          action={
            <Button size="sm" variant="secondary" onClick={() => void rentals.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl">Active rentals</h2>
              {active.length > 0 ? (
                <ButtonLink href="/browse" variant="ghost" size="sm">
                  Rent another <ArrowRight className="h-3.5 w-3.5" />
                </ButtonLink>
              ) : null}
            </div>
            {rentals.isLoading ? (
              <div className="space-y-4">
                <SkeletonCard lines={1} />
                <SkeletonCard lines={1} />
              </div>
            ) : active.length > 0 ? (
              <div className="stagger space-y-4">
                {active.map((rental) => (
                  <RentalCard key={rental.id} rental={rental} />
                ))}
              </div>
            ) : (
              <Card>
                <EmptyState
                  icon={<BatteryCharging className="h-6 w-6" />}
                  title="No powerbanks out"
                  description="Scan a powerbank at any partner shop, or browse what's available right now."
                  action={
                    <ButtonLink href="/browse">
                      <QrCode className="h-4 w-4" />
                      Rent a powerbank
                    </ButtonLink>
                  }
                />
              </Card>
            )}
          </section>

          {isNewCustomer ? (
            <section className="animate-rise-in">
              <h2 className="mb-4 font-display text-2xl">Before your first rental</h2>
              <Card className="divide-y divide-line-soft">
                {ONBOARDING.map(({ icon: Icon, title, body, href }, index) => (
                  <div key={title} className="flex items-center gap-4 p-5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint/10 text-mint">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        <span className="mr-2 font-mono text-xs text-mute">0{index + 1}</span>
                        {title}
                      </p>
                      <p className="text-sm text-fog">
                        {href && isStaffMember ? 'Ask an admin to credit your wallet.' : body}
                      </p>
                    </div>
                    {href && !isStaffMember ? (
                      <ButtonLink href={href} variant="secondary" size="sm">
                        Start
                      </ButtonLink>
                    ) : null}
                  </div>
                ))}
              </Card>
            </section>
          ) : null}

          {history.length > 0 || rentals.isLoading ? (
            <section>
              <h2 className="mb-4 font-display text-2xl">Recent rentals</h2>
              {rentals.isLoading ? (
                <SkeletonCard lines={1} />
              ) : (
                <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {history.map((rental) => (
                    <RentalCard key={rental.id} rental={rental} />
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" />
            <CardBody className="space-y-2.5">
              <ButtonLink href="/browse" className="w-full" size="lg">
                <QrCode className="h-4 w-4" />
                Rent a powerbank
              </ButtonLink>
              <ButtonLink href="/charging" variant="secondary" className="w-full" size="lg">
                <Zap className="h-4 w-4" />
                Charge a device
              </ButtonLink>
              {!isStaffMember ? (
                <Button variant="secondary" className="w-full" size="lg" onClick={() => setFundsOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Add funds
                </Button>
              ) : null}
              <Link
                href="/wallet"
                className="flex items-center justify-center gap-2 py-2 text-sm text-fog transition-colors hover:text-vellum"
              >
                <History className="h-4 w-4" />
                View transactions
              </Link>
            </CardBody>
          </Card>

          <Card className="bg-surface-2">
            <CardHeader title="Pricing" description="Charged from your wallet when a rental starts." />
            <CardBody>
              {pricing.isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              ) : pricing.data ? (
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-fog">Base · {formatHours(pricing.data.rental_duration_ms)}</dt>
                    <dd className="font-medium tabular">{formatKobo(pricing.data.base_rate_amount)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-fog">Each extra hour</dt>
                    <dd className="font-medium tabular">{formatKobo(pricing.data.hourly_overage_amount)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-fog">Overdue cap</dt>
                    <dd className="font-medium tabular">{formatKobo(pricing.data.max_overage_amount)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-fog">Pricing is unavailable right now.</p>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>

      {fundsOpen ? <LazyAddFundsModal open onClose={() => setFundsOpen(false)} /> : null}
    </>
  );
}
