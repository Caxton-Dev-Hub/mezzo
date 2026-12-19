'use client';

import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { BatteryFull, Check, Keyboard, PackageOpen, QrCode, Store, X } from 'lucide-react';
import { CheckoutFeedback } from '@/components/checkout-feedback';
import { LazyQRScanner } from '@/components/lazy';
import { WalletBalanceChip } from '@/components/wallet-balance-chip';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useAvailablePowerbanks, usePricing, useShopDirectory } from '@/hooks/queries';
import { useCheckout } from '@/hooks/use-checkout';
import type { PowerbankDto, RentalResponse } from '@/lib/api-client';
import { formatKobo } from '@/lib/money';
import { parseScanCode, scanPath } from '@/lib/scan-code';
import { cn, formatHours } from '@/lib/utils';

interface ShopGroup {
  shopId: string;
  units: PowerbankDto[];
}

function groupByShop(items: PowerbankDto[]): ShopGroup[] {
  const groups = new Map<string, PowerbankDto[]>();
  for (const item of items) {
    groups.set(item.shopId, [...(groups.get(item.shopId) ?? []), item]);
  }
  return [...groups.entries()]
    .map(([shopId, units]) => ({
      shopId,
      units: units.sort((a, b) => Number(a.number) - Number(b.number)),
    }))
    .sort((a, b) => b.units.length - a.units.length);
}

function ShopGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading powerbanks">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <div className="mt-6 grid grid-cols-4 gap-2">
            {Array.from({ length: 8 }, (_, unit) => (
              <Skeleton key={unit} className="h-12 rounded-xl" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BrowsePage() {
  const router = useRouter();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const powerbanks = useAvailablePowerbanks();
  const pricing = usePricing();
  const { shopName, shopLocation } = useShopDirectory();

  const onComplete = useCallback(
    (rentals: RentalResponse[]) => {
      toast.success(rentals.length === 1 ? 'Rental started. Enjoy the charge!' : `${rentals.length} rentals started.`);
      router.push(rentals.length === 1 ? `/dashboard/rentals/${rentals[0].id}` : '/dashboard');
    },
    [router],
  );
  const { rent, retry, pending, failure } = useCheckout(onComplete);

  const items = useMemo(() => powerbanks.data?.items ?? [], [powerbanks.data]);
  const shops = useMemo(() => groupByShop(items), [items]);
  const selectedUnits = items.filter((item) => selected.has(item.id));
  const total = pricing.data ? pricing.data.base_rate_amount * selectedUnits.length : null;

  const toggle = (id: string) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const openCode = (raw: string) => {
    const code = parseScanCode(raw);
    if (!code) {
      toast.error('That is not a Mezzo Charge powerbank code.');
      return;
    }
    router.push(scanPath(code));
  };

  const handleManual = (event: FormEvent) => {
    event.preventDefault();
    openCode(manualCode);
  };

  return (
    <div className={cn(selectedUnits.length > 0 && 'pb-28')}>
      <PageHeader
        eyebrow="Rent"
        title="Find a powerbank"
        description="Scan the code on a powerbank, or pick one from a shop below."
        actions={<WalletBalanceChip />}
      />

      <Card className="mb-8 overflow-hidden">
        <CardBody className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="font-display text-2xl">Scan to rent</h2>
            <p className="mt-1 text-sm text-fog">
              Every powerbank has a QR code on it. Scan it with your camera, or type the number printed beside it.
            </p>
            <form onSubmit={handleManual} className="mt-4 flex max-w-sm gap-2">
              <div className="relative min-w-0 flex-1">
                <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
                <Input
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  placeholder="Powerbank number"
                  aria-label="Powerbank number or code"
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="secondary" disabled={!manualCode.trim()}>
                Go
              </Button>
            </form>
          </div>
          <Button size="lg" onClick={() => setScannerOpen((open) => !open)} variant={scannerOpen ? 'secondary' : 'primary'}>
            {scannerOpen ? <X className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
            {scannerOpen ? 'Close camera' : 'Open camera'}
          </Button>
        </CardBody>
        {scannerOpen ? (
          <div className="animate-rise-in border-t border-line-soft bg-surface-2 p-6">
            <div className="mx-auto max-w-sm">
              <LazyQRScanner onScan={openCode} />
            </div>
          </div>
        ) : null}
      </Card>

      {failure ? (
        <div className="mb-6">
          <CheckoutFeedback failure={failure} onRetry={() => void retry()} />
        </div>
      ) : null}

      <div className="mb-4 flex items-end justify-between">
        <h2 className="font-display text-2xl">Available now</h2>
        {powerbanks.isSuccess ? (
          <p className="text-sm text-fog">
            <span className="font-medium text-vellum">{items.length}</span> ready across{' '}
            <span className="font-medium text-vellum">{shops.length}</span> shop{shops.length === 1 ? '' : 's'}
          </p>
        ) : null}
      </div>

      {powerbanks.isLoading ? (
        <ShopGridSkeleton />
      ) : powerbanks.isError ? (
        <Alert
          tone="danger"
          title="We couldn't load available powerbanks"
          action={
            <Button size="sm" variant="secondary" onClick={() => void powerbanks.refetch()}>
              Retry
            </Button>
          }
        />
      ) : shops.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PackageOpen className="h-6 w-6" />}
            title="Everything is out right now"
            description="All powerbanks are currently rented. This list refreshes automatically, so check back shortly."
          />
        </Card>
      ) : (
        <div className="stagger grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {shops.map((shop) => {
            const location = shopLocation(shop.shopId);
            return (
              <Card key={shop.shopId} className="flex flex-col p-6 transition-shadow hover:shadow-lift">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint/10 text-mint">
                    <Store className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-display text-xl">{shopName(shop.shopId)}</h3>
                    {location ? <p className="truncate text-sm text-fog">{location}</p> : null}
                  </div>
                  <Badge tone="mint" dot>
                    {shop.units.length} ready
                  </Badge>
                </div>

                <div className="mt-5 grid grid-cols-4 gap-2" role="group" aria-label="Select powerbanks">
                  {shop.units.map((unit) => {
                    const isSelected = selected.has(unit.id);
                    return (
                      <button
                        key={unit.id}
                        type="button"
                        onClick={() => toggle(unit.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'relative flex h-12 items-center justify-center gap-1 rounded-xl border text-sm font-medium tabular transition-all',
                          isSelected
                            ? 'border-mint bg-mint text-white shadow-mint'
                            : 'border-line bg-surface-2 text-vellum hover:border-mint/40 hover:bg-mint/5',
                        )}
                      >
                        {isSelected ? <Check className="h-3.5 w-3.5" /> : <BatteryFull className="h-3.5 w-3.5 text-mint" />}
                        {unit.number}
                      </button>
                    );
                  })}
                </div>

                <Button
                  variant="secondary"
                  className="mt-5 w-full"
                  onClick={() => router.push(`/scan?powerbank=${shop.units[0].id}`)}
                >
                  Rent #{shop.units[0].number}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {pricing.data ? (
        <p className="mt-10 text-center text-sm text-fog">
          {formatKobo(pricing.data.base_rate_amount)} per {formatHours(pricing.data.rental_duration_ms)} ·{' '}
          {formatKobo(pricing.data.hourly_overage_amount)} per extra hour, capped at{' '}
          {formatKobo(pricing.data.max_overage_amount)}
        </p>
      ) : null}

      {selectedUnits.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 animate-rise-in border-t border-line bg-surface/95 px-4 py-4 shadow-float backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-medium">
                {selectedUnits.length} powerbank{selectedUnits.length === 1 ? '' : 's'} selected
              </p>
              <p className="truncate text-sm text-fog">
                {selectedUnits.map((unit) => `#${unit.number}`).join(', ')}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="ghost" onClick={() => setSelected(new Set())} disabled={pending}>
                Clear
              </Button>
              <Button size="lg" loading={pending} onClick={() => void rent(selectedUnits)}>
                Rent{total !== null ? ` · ${formatKobo(total)}` : ''}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
