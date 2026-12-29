'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateDeviceChargingPriceSchema, type DeviceChargingPriceResponse } from '@mezzo/shared-types';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Card, CardHeader } from '../ui/card';
import { Field, Input } from '../ui/field';
import { SkeletonRows } from '../ui/skeleton';
import { toast } from '../ui/toast';
import { queryKeys, useDeviceChargingPrices } from '@/hooks/queries';
import { updateDeviceChargingPrice } from '@/lib/api-client';
import { DEVICES } from '@/lib/device-charging';
import { formatKobo, koboToNairaInput, parseNairaToKobo } from '@/lib/money';
import { errorMessage, formatDateTime } from '@/lib/utils';

function PriceRow({ item }: { item: DeviceChargingPriceResponse }) {
  const queryClient = useQueryClient();
  const { label, icon: Icon } = DEVICES[item.device];
  const saved = koboToNairaInput(item.price.amount);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const value = draft ?? saved;
  const inputId = `charging-price-${item.device}`;

  const mutation = useMutation({
    mutationFn: updateDeviceChargingPrice,
    onSuccess: async (updated) => {
      toast.success(`${label} charging is now ${formatKobo(updated.price.amount)}`);
      await queryClient.invalidateQueries({ queryKey: queryKeys.deviceChargingPrices });
      setDraft(null);
    },
    onError: (failure) => setError(errorMessage(failure, 'Could not save the price')),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const amount = parseNairaToKobo(value);
    if (amount === null) {
      setError('Enter a price in naira, e.g. 150');
      return;
    }
    const result = updateDeviceChargingPriceSchema.safeParse({ price: { amount, currency: 'NGN' } });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setError(undefined);
    mutation.mutate({ device: item.device, ...result.data });
  };

  return (
    <li className="px-6 py-4">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint/10 text-mint">
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-medium">{label}</p>
            <p className="text-sm text-mute">Last changed {formatDateTime(item.updatedAt)}</p>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <Field label="Price (₦)" htmlFor={inputId} error={error} className="w-full sm:w-44">
            <Input
              id={inputId}
              inputMode="decimal"
              autoComplete="off"
              value={value}
              disabled={mutation.isPending}
              aria-invalid={Boolean(error)}
              onChange={(event) => {
                setDraft(event.target.value);
                setError(undefined);
              }}
            />
          </Field>
          <Button
            type="submit"
            aria-label={`Save ${label.toLowerCase()} price`}
            loading={mutation.isPending}
            disabled={value.trim() === saved}
          >
            Save
          </Button>
        </div>
      </form>
    </li>
  );
}

export function DeviceChargingPricesPanel() {
  const prices = useDeviceChargingPrices();

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Device charging prices"
        description="What customers pay to charge one device. Changes apply immediately and are recorded in the audit log."
      />
      {prices.isLoading ? (
        <SkeletonRows rows={4} />
      ) : prices.isError ? (
        <div className="p-6">
          <Alert tone="danger" title="Could not load charging prices">
            {errorMessage(prices.error, 'Try again in a moment.')}
          </Alert>
        </div>
      ) : (
        <ul className="divide-y divide-line-soft">
          {prices.data?.map((item) => <PriceRow key={item.device} item={item} />)}
        </ul>
      )}
    </Card>
  );
}
