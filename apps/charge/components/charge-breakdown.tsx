'use client';

import { Card, CardBody, CardHeader } from './ui/card';
import { Skeleton } from './ui/skeleton';
import { usePricing } from '@/hooks/queries';
import { formatKobo } from '@/lib/money';
import { formatHours } from '@/lib/utils';

interface ChargeBreakdownProps {
  baseAmount: string;
  totalAmount: string;
  currency: string;
}

export function ChargeBreakdown({ baseAmount, totalAmount, currency }: ChargeBreakdownProps) {
  const { data: pricing, isLoading } = usePricing();
  const base = Number(baseAmount);
  const total = Number(totalAmount);
  const overage = Math.max(0, total - base);

  return (
    <Card>
      <CardHeader title="Charges" />
      <CardBody>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-fog">Base charge</dt>
            <dd className="font-medium tabular">{formatKobo(base, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-fog">Overdue charges</dt>
            <dd className={overage > 0 ? 'font-medium tabular text-seller-deep' : 'tabular text-mute'}>
              {formatKobo(overage, currency)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line-soft pt-3">
            <dt className="font-medium">Total</dt>
            <dd className="font-display text-3xl tabular">{formatKobo(total, currency)}</dd>
          </div>
        </dl>
        <div className="mt-5 rounded-xl bg-surface-2 p-4 text-xs leading-relaxed text-fog">
          {isLoading ? (
            <Skeleton className="h-3.5 w-4/5" />
          ) : pricing ? (
            <>
              The base charge covers {formatHours(pricing.rental_duration_ms)}. After that,{' '}
              {formatKobo(pricing.hourly_overage_amount)} is added per hour, capped at{' '}
              {formatKobo(pricing.max_overage_amount)}.
            </>
          ) : (
            'Overdue charges apply once the rental period ends.'
          )}
        </div>
      </CardBody>
    </Card>
  );
}
