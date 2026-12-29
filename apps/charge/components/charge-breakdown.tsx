'use client';

import { Card, CardBody, CardHeader } from './ui/card';
import type { RentalResponse } from '@/lib/api-client';
import { formatKobo } from '@/lib/money';
import { formatHours } from '@/lib/utils';

export function ChargeBreakdown({ rental }: { rental: RentalResponse }) {
  const currency = rental.totalChargedCurrency;
  const base = Number(rental.baseChargeAmount);
  const total = Number(rental.totalChargedAmount);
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
          The base charge covers {formatHours(Date.parse(rental.dueAt) - Date.parse(rental.startedAt))}. After that,{' '}
          {formatKobo(rental.hourlyOverageAmount, currency)} is added per hour, capped at{' '}
          {formatKobo(rental.maxOverageAmount, currency)}.
        </div>
      </CardBody>
    </Card>
  );
}
