'use client';

import { useQuery } from '@tanstack/react-query';
import { ReceiptText } from 'lucide-react';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardHeader } from './ui/card';
import { EmptyState } from './ui/empty-state';
import { SkeletonRows } from './ui/skeleton';
import { queryKeys, useShopDirectory } from '@/hooks/queries';
import { getOwnDeviceChargingPayments, getShopDeviceChargingPayments } from '@/lib/api-client';
import { DEVICES } from '@/lib/device-charging';
import { formatKobo } from '@/lib/money';
import { formatDateTime, shortRef } from '@/lib/utils';

const VIEWS = {
  own: {
    title: 'Your charging payments',
    description: 'Show the latest one to the staff when you hand over your device.',
    empty: 'Payments you make for charging will appear here.',
    queryFn: getOwnDeviceChargingPayments,
    refetchInterval: false,
  },
  shop: {
    title: 'Charging payments',
    description: 'Match the reference with the customer’s screen before plugging in their device.',
    empty: 'Customers’ charging payments will appear here.',
    queryFn: getShopDeviceChargingPayments,
    refetchInterval: 15_000,
  },
} as const;

export function DeviceChargingPayments({ view }: { view: keyof typeof VIEWS }) {
  const { title, description, empty, queryFn, refetchInterval } = VIEWS[view];
  const { shopName } = useShopDirectory();
  const payments = useQuery({ queryKey: queryKeys.deviceChargingPayments(view), queryFn, refetchInterval });

  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} description={description} />
      {payments.isLoading ? (
        <SkeletonRows rows={4} />
      ) : payments.isError ? (
        <div className="p-6">
          <Alert
            tone="danger"
            title="We couldn't load charging payments"
            action={
              <Button size="sm" variant="secondary" onClick={() => void payments.refetch()}>
                Retry
              </Button>
            }
          />
        </div>
      ) : !payments.data || payments.data.length === 0 ? (
        <EmptyState icon={<ReceiptText className="h-6 w-6" />} title="No payments yet" description={empty} />
      ) : (
        <ul className="divide-y divide-line-soft">
          {payments.data.map((payment) => {
            const { label, icon: Icon } = DEVICES[payment.device];
            return (
              <li key={payment.id} className="flex items-center gap-4 px-6 py-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint/10 text-mint">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {payment.quantity} × {label}
                  </p>
                  {view === 'shop' ? (
                    <p className="truncate text-sm text-fog">{payment.customerEmail ?? 'Unknown customer'}</p>
                  ) : null}
                  <p className="text-sm text-mute">
                    {shopName(payment.shopId)} · {formatDateTime(payment.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-medium tabular">{formatKobo(payment.total.amount, payment.total.currency)}</p>
                  <p className="font-mono text-xs text-mute">{shortRef(payment.id)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
