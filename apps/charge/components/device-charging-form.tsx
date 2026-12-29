'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DEVICE_CHARGING_MAX_QUANTITY,
  type ChargeableDevice,
  type DeviceChargingPriceResponse,
} from '@mezzo/shared-types';
import { Minus, Plus, Zap } from 'lucide-react';
import { LazyAddFundsModal } from './lazy';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Field, Select } from './ui/field';
import { toast } from './ui/toast';
import { queryKeys, useShopDirectory, useWalletBalance } from '@/hooks/queries';
import { payForDeviceCharging } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { DEVICES } from '@/lib/device-charging';
import { formatKobo, formatKoboCompact } from '@/lib/money';
import { cn, errorMessage } from '@/lib/utils';

export function DeviceChargingForm({ prices }: { prices: DeviceChargingPriceResponse[] }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { shops } = useShopDirectory();
  const wallet = useWalletBalance();
  const [device, setDevice] = useState<ChargeableDevice>('PHONE');
  const [quantity, setQuantity] = useState(1);
  const [chosenShopId, setChosenShopId] = useState('');
  const [fundsOpen, setFundsOpen] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const shopId = chosenShopId || (shops.length === 1 ? shops[0].id : '');
  const unitPrice = prices.find((item) => item.device === device)?.price.amount ?? null;
  const total = unitPrice === null ? null : unitPrice * quantity;
  const isShort = total !== null && wallet.data !== undefined && wallet.data.available.amount < total;
  const canAddFunds = user?.role !== 'STAFF';

  const mutation = useMutation({
    mutationFn: payForDeviceCharging,
    onSuccess: (payment) => {
      idempotencyKeyRef.current = null;
      setQuantity(1);
      toast.success(`${formatKobo(payment.total.amount)} paid. Hand your device to the staff.`);
    },
    onSettled: () =>
      Promise.all(
        [queryKeys.deviceCharging, ['wallet']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });

  const changeEntry = (apply: () => void) => {
    apply();
    idempotencyKeyRef.current = null;
    mutation.reset();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!shopId || unitPrice === null) {
      return;
    }
    idempotencyKeyRef.current ??= crypto.randomUUID();
    mutation.mutate({
      shopId,
      device,
      quantity,
      unitPrice: { amount: unitPrice, currency: 'NGN' },
      idempotencyKey: idempotencyKeyRef.current,
    });
  };

  return (
    <Card>
      <CardHeader title="What are you charging?" description="Prices are per device." />
      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Device">
            {prices.map((item) => {
              const { label, icon: Icon } = DEVICES[item.device];
              const isSelected = item.device === device;
              return (
                <button
                  key={item.device}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={mutation.isPending}
                  onClick={() => changeEntry(() => setDevice(item.device))}
                  className={cn(
                    'flex flex-col items-center gap-2 rounded-xl border px-3 py-5 transition-all',
                    isSelected
                      ? 'border-mint bg-mint/10 text-mint-deep'
                      : 'border-line bg-surface-2 text-vellum hover:border-mint/40 hover:bg-mint/5',
                  )}
                >
                  <Icon className="h-6 w-6" />
                  <span className="text-sm font-medium">{label}</span>
                  <span className="text-sm tabular text-fog">{formatKoboCompact(item.price.amount)}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_auto]">
            <Field label="Shop" htmlFor="charging-shop">
              <Select
                id="charging-shop"
                value={shopId}
                disabled={mutation.isPending}
                onChange={(event) => changeEntry(() => setChosenShopId(event.target.value))}
              >
                <option value="">Choose the shop you are in</option>
                {shops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name} · {shop.location}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="How many" htmlFor="charging-quantity">
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="One fewer"
                  disabled={quantity === 1 || mutation.isPending}
                  onClick={() => changeEntry(() => setQuantity(quantity - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <output id="charging-quantity" className="w-10 text-center font-medium tabular">
                  {quantity}
                </output>
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="One more"
                  disabled={quantity === DEVICE_CHARGING_MAX_QUANTITY || mutation.isPending}
                  onClick={() => changeEntry(() => setQuantity(quantity + 1))}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </Field>
          </div>

          {isShort ? (
            <Alert
              tone="warning"
              title="Your wallet balance is too low"
              action={
                canAddFunds ? (
                  <Button size="sm" onClick={() => setFundsOpen(true)}>
                    Add funds
                  </Button>
                ) : null
              }
            >
              {canAddFunds ? 'Top up and try again.' : 'Ask an admin to credit your wallet.'}
            </Alert>
          ) : mutation.isError ? (
            <Alert tone="danger">{errorMessage(mutation.error, 'Could not take the payment. Try again.')}</Alert>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={mutation.isPending}
            disabled={!shopId || total === null || isShort}
          >
            <Zap className="h-4 w-4" />
            Pay{total !== null ? ` ${formatKobo(total)}` : ''} from wallet
          </Button>
        </form>
      </CardBody>
      {fundsOpen ? <LazyAddFundsModal open onClose={() => setFundsOpen(false)} /> : null}
    </Card>
  );
}
