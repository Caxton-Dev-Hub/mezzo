'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { BatteryCharging, ChevronRight, MapPin } from 'lucide-react';
import { RentalStatusBadge } from './rental-status-badge';
import type { RentalResponse } from '@/lib/api-client';
import { useShopDirectory } from '@/hooks/queries';
import { useNow } from '@/hooks/use-now';
import { formatKobo } from '@/lib/money';
import { rentalTimeline } from '@/lib/rental';
import { cn, formatDate, formatDuration, shortRef } from '@/lib/utils';

interface RentalCardProps {
  rental: RentalResponse;
  action?: ReactNode;
}

export function RentalCard({ rental, action }: RentalCardProps) {
  const now = useNow();
  const { shopName } = useShopDirectory();
  const timeline = rentalTimeline(rental, now);

  return (
    <div className="group relative rounded-2xl border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift">
      <div className="flex items-start gap-4">
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
            timeline.isOverdue ? 'bg-seller/10 text-seller' : timeline.isOpen ? 'bg-mint/10 text-mint' : 'bg-ink-2 text-fog',
          )}
        >
          <BatteryCharging className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/rentals/${rental.id}`}
              className="font-medium after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
            >
              Rental <span className="font-mono text-sm text-fog">#{shortRef(rental.id)}</span>
            </Link>
            <RentalStatusBadge status={rental.status} />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-fog">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-2 min-w-0">{shopName(rental.shopId)}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="font-medium tabular">{formatKobo(rental.totalChargedAmount, rental.totalChargedCurrency)}</p>
          <ChevronRight className="ml-auto mt-1 h-4 w-4 text-mute transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>

      {timeline.isOpen ? (
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs">
            <span className={timeline.isOverdue ? 'font-medium text-seller-deep' : 'text-fog'}>
              {timeline.isOverdue
                ? `Overdue by ${formatDuration(timeline.overdueMs)}`
                : `${formatDuration(timeline.remainingMs)} left`}
            </span>
            <span className="text-mute">Due {formatDate(rental.dueAt)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-2">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-700',
                timeline.isOverdue ? 'bg-seller' : 'bg-mint',
              )}
              style={{ width: `${Math.round(timeline.progress * 100)}%` }}
            />
          </div>
        </div>
      ) : rental.returnedAt ? (
        <p className="mt-3 text-xs text-mute">Returned {formatDate(rental.returnedAt)}</p>
      ) : null}

      {action ? <div className="relative z-10 mt-4 flex justify-end">{action}</div> : null}
    </div>
  );
}
