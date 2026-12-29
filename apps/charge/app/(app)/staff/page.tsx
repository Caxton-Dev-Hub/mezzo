'use client';

import { useState } from 'react';
import { AlarmClock, BatteryCharging, PackageCheck, ScanLine, ShoppingBag } from 'lucide-react';
import { AccessoryForm } from '@/components/accessory-form';
import { DeviceChargingPayments } from '@/components/device-charging-payments';
import { RentalActions } from '@/components/rental-actions';
import { RentalCard } from '@/components/rental-card';
import { StaffCashPanel } from '@/components/staff-cash-panel';
import { StaffCheckoutForm } from '@/components/staff-checkout-form';
import { StaffCustomerLookup } from '@/components/staff-customer-lookup';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonCard } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { Tabs } from '@/components/ui/tabs';
import { useRentals } from '@/hooks/queries';
import { useNow } from '@/hooks/use-now';
import { useAuthStore } from '@/lib/auth';
import { isOpenRental, rentalTimeline } from '@/lib/rental';

type Tab = 'rentals' | 'checkout' | 'charging' | 'customers' | 'cash' | 'sales';

export default function StaffPage() {
  const [tab, setTab] = useState<Tab>('rentals');
  const now = useNow();
  const rentals = useRentals();
  const role = useAuthStore((state) => state.user?.role);
  const isAdmin = role === 'ADMIN';

  const open = (rentals.data?.rentals ?? [])
    .filter(isOpenRental)
    .map((rental) => ({ rental, timeline: rentalTimeline(rental, now) }))
    .sort((a, b) => Number(b.timeline.isOverdue) - Number(a.timeline.isOverdue) || a.timeline.remainingMs - b.timeline.remainingMs);
  const overdueCount = open.filter((entry) => entry.timeline.isOverdue).length;

  return (
    <>
      <PageHeader
        eyebrow="Staff"
        title="Shop counter"
        description="Check powerbanks in and out, take customer details and cash, and record accessory sales."
        actions={
          <ButtonLink href="/staff/scan" variant="secondary">
            <ScanLine className="h-4 w-4" />
            Scan a powerbank
          </ButtonLink>
        }
      />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Out with customers"
          value={open.length}
          icon={<BatteryCharging className="h-4 w-4" />}
          loading={rentals.isLoading}
        />
        <StatCard
          label="Overdue"
          value={overdueCount}
          icon={<AlarmClock className="h-4 w-4" />}
          loading={rentals.isLoading}
          hint={overdueCount > 0 ? 'Follow up with these customers' : 'All on time'}
        />
        <StatCard
          label="Due back in 3 hours"
          value={open.filter((entry) => !entry.timeline.isOverdue && entry.timeline.remainingMs < 3 * 3_600_000).length}
          icon={<PackageCheck className="h-4 w-4" />}
          loading={rentals.isLoading}
        />
      </div>

      <Tabs
        className="mb-6"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'rentals', label: 'Active rentals', count: open.length },
          { value: 'checkout', label: 'New rental' },
          { value: 'charging', label: 'Charging' },
          { value: 'customers', label: 'Customers' },
          ...(role === 'STAFF' ? [{ value: 'cash' as const, label: 'Cash top-up' }] : []),
          { value: 'sales', label: 'Accessory sale' },
        ]}
      />

      {tab === 'rentals' ? (
        rentals.isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : rentals.isError ? (
          <Alert
            tone="danger"
            title="We couldn't load rentals"
            action={
              <Button size="sm" variant="secondary" onClick={() => void rentals.refetch()}>
                Retry
              </Button>
            }
          />
        ) : open.length === 0 ? (
          <Card>
            <EmptyState
              icon={<PackageCheck className="h-6 w-6" />}
              title="Nothing out right now"
              description="Every powerbank is back in the shop."
              action={<Button onClick={() => setTab('checkout')}>Start a rental</Button>}
            />
          </Card>
        ) : (
          <div className="stagger grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {open.map(({ rental }) => (
              <RentalCard key={rental.id} rental={rental} action={<RentalActions rental={rental} compact />} />
            ))}
          </div>
        )
      ) : null}

      {tab === 'checkout' ? (
        <div className="max-w-2xl animate-fade-in">
          <StaffCheckoutForm />
        </div>
      ) : null}

      {tab === 'charging' ? (
        <div className="max-w-2xl animate-fade-in">
          <DeviceChargingPayments view="shop" />
        </div>
      ) : null}

      {tab === 'customers' ? (
        <div className="max-w-2xl animate-fade-in">
          <StaffCustomerLookup />
        </div>
      ) : null}

      {tab === 'cash' ? <StaffCashPanel /> : null}

      {tab === 'sales' ? (
        <div className="max-w-2xl animate-fade-in">
          <AccessoryForm />
        </div>
      ) : null}

      <p className="mt-10 flex items-center gap-2 text-xs text-mute">
        <ShoppingBag className="h-3.5 w-3.5" />
        {isAdmin ? 'You are seeing rentals across every shop.' : 'Rentals shown are for the shops you are assigned to.'}
      </p>
    </>
  );
}
