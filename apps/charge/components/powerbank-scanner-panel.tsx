'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PowerbankStatus } from '@mezzo/shared-types';
import { BatteryCharging, ScanSearch, Wrench, XOctagon, Hourglass, CircleCheck } from 'lucide-react';
import { PowerbankStatusBadge } from './powerbank-status-badge';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardBody } from './ui/card';
import { EmptyState } from './ui/empty-state';
import { Modal } from './ui/modal';
import { Skeleton } from './ui/skeleton';
import { toast } from './ui/toast';
import { queryKeys, useShopDirectory } from '@/hooks/queries';
import {
  getPowerbank,
  getPowerbanks,
  setPowerbankStatus,
  type PowerbankAction,
  type PowerbankDto,
} from '@/lib/api-client';
import type { ScanCode } from '@/lib/scan-code';
import { errorMessage, formatDateTime, titleCase } from '@/lib/utils';

const ACTIONS: Array<{
  action: PowerbankAction;
  target: PowerbankStatus;
  label: string;
  icon: typeof Wrench;
  danger: boolean;
}> = [
  { action: 'available', target: PowerbankStatus.AVAILABLE, label: 'Available', icon: CircleCheck, danger: false },
  { action: 'maintenance', target: PowerbankStatus.MAINTENANCE, label: 'Maintenance', icon: Wrench, danger: false },
  { action: 'unreturned', target: PowerbankStatus.UNRETURNED, label: 'Unreturned', icon: Hourglass, danger: true },
  { action: 'lost', target: PowerbankStatus.LOST, label: 'Lost', icon: XOctagon, danger: true },
];

const ON_RENTAL: readonly PowerbankStatus[] = [PowerbankStatus.RENTED, PowerbankStatus.OVERDUE];

async function resolve(code: ScanCode): Promise<PowerbankDto[]> {
  if (code.kind === 'id') {
    return [await getPowerbank(code.id)];
  }
  const { items } = await getPowerbanks();
  return items.filter((item) => item.number === code.number && (!code.shopId || item.shopId === code.shopId));
}

export function PowerbankScannerPanel({ code }: { code: ScanCode | null }) {
  const queryClient = useQueryClient();
  const { shopName } = useShopDirectory();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<(typeof ACTIONS)[number] | null>(null);

  const lookup = useQuery({
    queryKey: ['powerbanks', 'scan', code],
    queryFn: () => resolve(code as ScanCode),
    enabled: code !== null,
  });

  const mutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: PowerbankAction }) => setPowerbankStatus(id, action),
    onSuccess: async (updated) => {
      toast.success(`Powerbank #${updated.number} is now ${titleCase(updated.status).toLowerCase()}`);
      setConfirming(null);
      queryClient.setQueryData<PowerbankDto[]>(['powerbanks', 'scan', code], (current) =>
        current?.map((item) => (item.id === updated.id ? updated : item)),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.powerbanks }),
        queryClient.invalidateQueries({ queryKey: queryKeys.rentals }),
      ]);
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not update the powerbank')),
  });

  if (!code) {
    return (
      <Card className="h-full">
        <EmptyState
          className="h-full justify-center"
          icon={<ScanSearch className="h-6 w-6" />}
          title="Scan a powerbank"
          description="Point the camera at a powerbank's QR code, or type its number, to see and change its status."
        />
      </Card>
    );
  }

  if (lookup.isLoading) {
    return (
      <Card>
        <CardBody className="space-y-4" role="status" aria-label="Loading powerbank">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {ACTIONS.map((item) => (
              <Skeleton key={item.action} className="h-11 rounded-xl" />
            ))}
          </div>
        </CardBody>
      </Card>
    );
  }

  const matches = lookup.data ?? [];
  const powerbank = matches.length === 1 ? matches[0] : matches.find((item) => item.id === chosenId);

  if (lookup.isError || matches.length === 0) {
    return (
      <Alert tone="danger" title="Powerbank not found">
        {lookup.isError ? errorMessage(lookup.error, 'The lookup failed.') : 'No powerbank matches that code in your shops.'}
      </Alert>
    );
  }

  if (!powerbank) {
    return (
      <Card>
        <CardBody>
          <p className="font-medium">Several shops have powerbank #{matches[0].number}</p>
          <p className="mt-1 text-sm text-fog">Pick the shop this one belongs to.</p>
          <div className="mt-4 space-y-2">
            {matches.map((item) => (
              <Button key={item.id} variant="secondary" className="w-full justify-between" onClick={() => setChosenId(item.id)}>
                {shopName(item.shopId)}
                <PowerbankStatusBadge status={item.status} />
              </Button>
            ))}
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card className="animate-rise-in">
      <CardBody>
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-mint/10 text-mint">
            <BatteryCharging className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-3xl">#{powerbank.number}</p>
            <p className="text-sm text-fog">{shopName(powerbank.shopId)}</p>
          </div>
          <PowerbankStatusBadge status={powerbank.status} />
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-surface-2 p-4 text-sm">
          <div>
            <dt className="text-xs uppercase tracking-wider text-mute">Last updated</dt>
            <dd className="mt-0.5">{formatDateTime(powerbank.updatedAt)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-mute">ID</dt>
            <dd className="mt-0.5 truncate font-mono text-xs">{powerbank.id}</dd>
          </div>
        </dl>

        <p className="mb-2 mt-6 text-xs font-medium uppercase tracking-wider text-mute">Change status</p>
        <div className="grid grid-cols-2 gap-2">
          {ACTIONS.map((item) => {
            const Icon = item.icon;
            const current = powerbank.status === item.target;
            return (
              <Button
                key={item.action}
                variant={item.danger ? 'danger-soft' : 'secondary'}
                disabled={current || mutation.isPending}
                onClick={() =>
                  item.danger ? setConfirming(item) : mutation.mutate({ id: powerbank.id, action: item.action })
                }
                loading={mutation.isPending && mutation.variables?.action === item.action && !item.danger}
              >
                <Icon className="h-4 w-4" />
                {item.action === 'available' && powerbank.status === PowerbankStatus.CHARGING ? 'Mark charged' : item.label}
              </Button>
            );
          })}
        </div>
      </CardBody>

      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        dismissible={!mutation.isPending}
        size="sm"
        title={`Mark #${powerbank.number} as ${confirming?.label.toLowerCase() ?? ''}?`}
        description="This takes the powerbank out of circulation until it is marked available again."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(null)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={mutation.isPending}
              onClick={() => confirming && mutation.mutate({ id: powerbank.id, action: confirming.action })}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-fog">
          {ON_RENTAL.includes(powerbank.status)
            ? 'This also closes the open rental as unreturned, so late fees stop. If the powerbank turns up, check that rental in.'
            : 'You can reverse this later from the powerbank list.'}
        </p>
      </Modal>
    </Card>
  );
}
