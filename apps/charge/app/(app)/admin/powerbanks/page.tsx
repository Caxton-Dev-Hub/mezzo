'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PowerbankStatus } from '@mezzo/shared-types';
import { BatteryCharging, CircleCheck, Plus, QrCode, Search, Wrench } from 'lucide-react';
import { LazyPowerbankQRModal } from '@/components/lazy';
import { PowerbankStatusBadge } from '@/components/powerbank-status-badge';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRows } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { queryKeys, useShops } from '@/hooks/queries';
import {
  createPowerbank,
  getPowerbanks,
  setPowerbankStatus,
  type PowerbankAction,
  type PowerbankDto,
} from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/utils';

type Filter = 'ALL' | PowerbankStatus;

const NUMBER_PATTERN = /^[1-9]\d?$/;

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: PowerbankStatus.AVAILABLE, label: 'Available' },
  { value: PowerbankStatus.CHARGING, label: 'Charging' },
  { value: PowerbankStatus.RENTED, label: 'Rented' },
  { value: PowerbankStatus.OVERDUE, label: 'Overdue' },
  { value: PowerbankStatus.MAINTENANCE, label: 'Maintenance' },
  { value: PowerbankStatus.UNRETURNED, label: 'Unreturned' },
  { value: PowerbankStatus.LOST, label: 'Lost' },
];

const IN_USE = new Set<PowerbankStatus>([PowerbankStatus.RENTED, PowerbankStatus.OVERDUE]);

function CreatePowerbankForm() {
  const queryClient = useQueryClient();
  const { data: shops = [] } = useShops();
  const [shopId, setShopId] = useState('');
  const [number, setNumber] = useState('');
  const [errors, setErrors] = useState<{ shopId?: string; number?: string }>({});

  const mutation = useMutation({
    mutationFn: createPowerbank,
    onSuccess: async (created) => {
      toast.success(`Powerbank #${created.number} added`);
      setNumber('');
      await queryClient.invalidateQueries({ queryKey: ['powerbanks'] });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not add the powerbank')),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      shopId: shopId ? undefined : 'Choose a shop',
      number: NUMBER_PATTERN.test(number.trim()) ? undefined : 'Use a number from 1 to 99',
    };
    setErrors(next);
    if (!next.shopId && !next.number) {
      mutation.mutate({ shopId, number: number.trim() });
    }
  };

  return (
    <Card className="mb-8">
      <CardHeader title="Add a powerbank" description="Numbers are unique within a shop. Print its QR code once it is added." />
      <CardBody>
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 items-start gap-4 sm:grid-cols-[1fr_10rem_auto]">
          <Field label="Shop" htmlFor="new-shop" error={errors.shopId}>
            <Select id="new-shop" value={shopId} onChange={(event) => setShopId(event.target.value)} aria-invalid={Boolean(errors.shopId)}>
              <option value="">Select a shop</option>
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name} · {shop.location}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Number" htmlFor="new-number" error={errors.number}>
            <Input
              id="new-number"
              inputMode="numeric"
              placeholder="1–99"
              maxLength={2}
              value={number}
              onChange={(event) => setNumber(event.target.value.replace(/\D/g, ''))}
              aria-invalid={Boolean(errors.number)}
            />
          </Field>
          <Button type="submit" loading={mutation.isPending} className="sm:mt-7">
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

export default function PowerbanksPage() {
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { data: shops = [] } = useShops();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [shopFilter, setShopFilter] = useState('');
  const [search, setSearch] = useState('');
  const [qrFor, setQrFor] = useState<PowerbankDto | null>(null);

  const query = useQuery({ queryKey: queryKeys.powerbanks, queryFn: getPowerbanks });

  const mutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: PowerbankAction }) => setPowerbankStatus(id, action),
    onSuccess: async (updated) => {
      toast.success(`Powerbank #${updated.number} updated`);
      await queryClient.invalidateQueries({ queryKey: ['powerbanks'] });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not update the powerbank')),
  });

  const shopLabel = (shopId: string) => shops.find((shop) => shop.id === shopId)?.name ?? 'Unknown shop';

  const items = query.data?.items ?? [];
  const inShop = shopFilter ? items.filter((item) => item.shopId === shopFilter) : items;
  const counts = inShop.reduce<Record<string, number>>((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});
  const visible = inShop
    .filter((item) => filter === 'ALL' || item.status === filter)
    .filter((item) => !search.trim() || item.number === search.trim())
    .sort((a, b) => shopLabel(a.shopId).localeCompare(shopLabel(b.shopId)) || Number(a.number) - Number(b.number));

  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Powerbanks"
        description="Every unit across your shops, with its live status and QR code."
        actions={
          <ButtonLink href="/staff/scan" variant="secondary">
            <QrCode className="h-4 w-4" />
            Scan a unit
          </ButtonLink>
        }
      />

      {isAdmin ? <CreatePowerbankForm /> : null}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={FILTERS.map((item) => ({
            ...item,
            count: query.data ? (item.value === 'ALL' ? inShop.length : counts[item.value] ?? 0) : undefined,
          }))}
        />
        <div className="flex gap-2">
          <Select value={shopFilter} onChange={(event) => setShopFilter(event.target.value)} aria-label="Filter by shop" className="w-44">
            <option value="">All shops</option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </Select>
          <div className="relative w-28">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value.replace(/\D/g, ''))}
              placeholder="No."
              aria-label="Find by number"
              inputMode="numeric"
              className="pl-9"
            />
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <CardBody>
            <SkeletonRows rows={8} />
          </CardBody>
        ) : query.isError ? (
          <CardBody>
            <Alert tone="danger" title="Could not load powerbanks">
              {errorMessage(query.error, 'Try again in a moment.')}
            </Alert>
          </CardBody>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<BatteryCharging className="h-6 w-6" />}
            title={items.length === 0 ? 'No powerbanks yet' : 'Nothing matches these filters'}
            description={items.length === 0 && isAdmin ? 'Add your first unit above.' : undefined}
          />
        ) : (
          <ul className="stagger divide-y divide-line-soft">
            {visible.map((item) => {
              const busy = mutation.isPending && mutation.variables?.id === item.id;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/60">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint/10 font-display text-lg text-mint-deep">
                    {item.number}
                  </div>
                  <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
                    <p className="font-medium">Powerbank #{item.number}</p>
                    <p className="truncate text-sm text-fog">{shopLabel(item.shopId)}</p>
                  </div>
                  <PowerbankStatusBadge status={item.status} />
                  <div className="flex gap-1.5">
                    {item.status !== PowerbankStatus.AVAILABLE && !IN_USE.has(item.status) ? (
                      <Button
                        size="sm"
                        variant="mint-soft"
                        loading={busy && mutation.variables?.action === 'available'}
                        disabled={busy}
                        onClick={() => mutation.mutate({ id: item.id, action: 'available' })}
                      >
                        <CircleCheck className="h-4 w-4" />
                        {item.status === PowerbankStatus.CHARGING ? 'Mark charged' : 'Available'}
                      </Button>
                    ) : null}
                    {item.status === PowerbankStatus.AVAILABLE ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy && mutation.variables?.action === 'maintenance'}
                        disabled={busy}
                        onClick={() => mutation.mutate({ id: item.id, action: 'maintenance' })}
                      >
                        <Wrench className="h-4 w-4" />
                        Maintenance
                      </Button>
                    ) : null}
                    <Button size="icon" variant="ghost" aria-label={`QR code for powerbank ${item.number}`} onClick={() => setQrFor(item)}>
                      <QrCode className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {qrFor ? <LazyPowerbankQRModal powerbank={qrFor} onClose={() => setQrFor(null)} /> : null}
    </>
  );
}
