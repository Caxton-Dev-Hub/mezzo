'use client';

import { DeviceChargingForm } from '@/components/device-charging-form';
import { DeviceChargingPayments } from '@/components/device-charging-payments';
import { WalletBalanceChip } from '@/components/wallet-balance-chip';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonCard } from '@/components/ui/skeleton';
import { useDeviceChargingPrices } from '@/hooks/queries';

export default function ChargingPage() {
  const prices = useDeviceChargingPrices();

  return (
    <>
      <PageHeader
        eyebrow="Charge"
        title="Charge your device"
        description="Pay from your wallet, then hand your device to the staff at the counter."
        actions={<WalletBalanceChip />}
      />
      <div className="max-w-3xl space-y-8">
        {prices.isLoading ? (
          <SkeletonCard lines={5} />
        ) : prices.isError || !prices.data ? (
          <Alert
            tone="danger"
            title="We couldn't load charging prices"
            action={
              <Button size="sm" variant="secondary" onClick={() => void prices.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <DeviceChargingForm prices={prices.data} />
        )}
        <DeviceChargingPayments view="own" />
      </div>
    </>
  );
}
