'use client';

import { Suspense, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BatteryCharging, BatteryWarning, ChevronRight, MapPin, QrCode, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { CheckoutFeedback } from '@/components/checkout-feedback';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useAvailablePowerbanks, usePricing, useShopDirectory } from '@/hooks/queries';
import { useCheckout } from '@/hooks/use-checkout';
import type { PowerbankDto, RentalResponse } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { formatKobo } from '@/lib/money';
import { loginPath } from '@/lib/redirect';
import { parseScanParams } from '@/lib/scan-code';
import { formatHours } from '@/lib/utils';

function ScanSkeleton() {
  return (
    <Card className="overflow-hidden" role="status" aria-label="Loading powerbank">
      <div className="flex flex-col items-center bg-mint/5 p-10">
        <Skeleton className="h-20 w-20 rounded-3xl" />
        <Skeleton className="mt-5 h-8 w-48" />
        <Skeleton className="mt-3 h-4 w-32" />
      </div>
      <CardBody className="space-y-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </CardBody>
    </Card>
  );
}

function RentConfirm({ unit }: { unit: PowerbankDto }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { shopName, shopLocation } = useShopDirectory();
  const pricing = usePricing();

  const onComplete = useCallback(
    (rentals: RentalResponse[]) => {
      toast.success(`Rental started for powerbank #${unit.number}`);
      router.push(`/dashboard/rentals/${rentals[0].id}`);
    },
    [router, unit.number],
  );
  const { rent, retry, pending, failure } = useCheckout(onComplete);
  const location = shopLocation(unit.shopId);
  const returnHere = `${pathname}?${searchParams.toString()}`;

  return (
    <Card className="animate-rise-in overflow-hidden">
      <div className="flex flex-col items-center border-b border-line-soft bg-gradient-to-b from-mint/10 to-transparent px-6 pb-8 pt-10 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-mint text-white shadow-mint">
          <BatteryCharging className="h-10 w-10" />
        </div>
        <h1 className="mt-5 font-display text-4xl">Powerbank #{unit.number}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-fog">
          <MapPin className="h-3.5 w-3.5" />
          {shopName(unit.shopId)}
          {location ? ` · ${location}` : ''}
        </p>
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/10 px-2.5 py-0.5 text-xs font-medium text-mint-deep">
          <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-mint" />
          Ready to rent
        </span>
      </div>

      <CardBody className="space-y-5">
        {pricing.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
          </div>
        ) : pricing.data ? (
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-fog">Charged now · {formatHours(pricing.data.rental_duration_ms)}</dt>
              <dd className="font-display text-2xl tabular">{formatKobo(pricing.data.base_rate_amount)}</dd>
            </div>
            <div className="flex justify-between text-fog">
              <dt>If you keep it longer</dt>
              <dd className="tabular">
                {formatKobo(pricing.data.hourly_overage_amount)}/hr, max {formatKobo(pricing.data.max_overage_amount)}
              </dd>
            </div>
          </dl>
        ) : null}

        {failure ? <CheckoutFeedback failure={failure} onRetry={() => void retry()} /> : null}

        {isAuthenticated ? (
          <Button size="lg" className="w-full" loading={pending} onClick={() => void rent([unit])}>
            Start rental
          </Button>
        ) : (
          <>
            <ButtonLink href={loginPath(returnHere)} size="lg" className="w-full">
              Log in to rent
            </ButtonLink>
            <p className="text-center text-sm text-fog">
              New here?{' '}
              <a
                href={`/register?redirectTo=${encodeURIComponent(returnHere)}`}
                className="font-medium text-mint hover:text-mint-deep"
              >
                Create an account
              </a>
            </p>
          </>
        )}

        <p className="flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-xs text-fog">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
          Paid from your Mezzo wallet. Return it to any partner shop and staff will check it in.
        </p>
      </CardBody>
    </Card>
  );
}

function ChooseShop({ units }: { units: PowerbankDto[] }) {
  const { shopName } = useShopDirectory();
  return (
    <Card className="animate-rise-in">
      <CardBody>
        <h1 className="font-display text-3xl">Which shop are you at?</h1>
        <p className="mt-1 text-sm text-fog">
          Powerbank #{units[0].number} is available at more than one shop. Choose the one in front of you.
        </p>
        <div className="mt-5 space-y-2">
          {units.map((unit) => (
            <a
              key={unit.id}
              href={`/scan?powerbank=${unit.id}`}
              className="flex items-center justify-between rounded-xl border border-line px-4 py-3 transition-colors hover:border-mint/40 hover:bg-mint/5"
            >
              <span className="font-medium">{shopName(unit.shopId)}</span>
              <ChevronRight className="h-4 w-4 text-mute" />
            </a>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

function ScanContent() {
  const searchParams = useSearchParams();
  const code = parseScanParams(searchParams);
  const available = useAvailablePowerbanks(code?.kind === 'number' ? (code.shopId ?? undefined) : undefined, code !== null);

  if (!code) {
    return (
      <Card>
        <EmptyState
          icon={<QrCode className="h-6 w-6" />}
          title="This code isn't recognised"
          description="Scan the QR code printed on a Mezzo Charge powerbank, or browse what's available."
          action={<ButtonLink href="/browse">Browse powerbanks</ButtonLink>}
        />
      </Card>
    );
  }

  if (available.isLoading) {
    return <ScanSkeleton />;
  }

  const items = available.data?.items ?? [];
  const matches =
    code.kind === 'id' ? items.filter((item) => item.id === code.id) : items.filter((item) => item.number === code.number);

  if (matches.length === 1) {
    return <RentConfirm unit={matches[0]} />;
  }
  if (matches.length > 1) {
    return <ChooseShop units={matches} />;
  }

  return (
    <Card>
      <EmptyState
        icon={<BatteryWarning className="h-6 w-6" />}
        title={available.isError ? 'We could not check this powerbank' : 'This powerbank is not available'}
        description={
          available.isError
            ? 'Check your connection and try again.'
            : 'It may already be rented or out for maintenance. Ask shop staff, or pick another one.'
        }
        action={
          available.isError ? (
            <Button onClick={() => void available.refetch()}>Try again</Button>
          ) : (
            <ButtonLink href="/browse">See available powerbanks</ButtonLink>
          )
        }
      />
    </Card>
  );
}

export default function ScanPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-md">
        <Suspense fallback={<ScanSkeleton />}>
          <ScanContent />
        </Suspense>
      </div>
    </AppShell>
  );
}
