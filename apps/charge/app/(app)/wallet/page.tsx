'use client';

import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Clock, Plus, ReceiptText, ShieldCheck } from 'lucide-react';
import { LazyAddFundsModal } from '@/components/lazy';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, SkeletonRows } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth';
import { useWalletActivity, useWalletBalance } from '@/hooks/queries';
import type { WalletActivityKind } from '@/lib/api-client';
import { formatKobo } from '@/lib/money';
import { cn, formatDateTime } from '@/lib/utils';

const LABELS: Record<Exclude<WalletActivityKind, 'OTHER'>, string> = {
  WALLET_TOPUP: 'Wallet top-up',
  ESCROW_FUNDING: 'Payment',
  ESCROW_RELEASE: 'Payment received',
  ESCROW_REFUND: 'Refund',
  DISPUTE_RESOLUTION: 'Dispute resolution',
  PAYOUT: 'Withdrawal',
  PAYOUT_REVERSAL: 'Withdrawal reversed',
  ADMIN_CREDIT: 'Account credit',
  DEVICE_CHARGING: 'Device charging',
};

function activityLabel(kind: WalletActivityKind, credit: boolean): string {
  if (kind === 'OTHER') {
    return credit ? 'Account credit' : 'Rental charge';
  }
  if (kind === 'WALLET_TOPUP' && !credit) {
    return 'Customer top-up';
  }
  if (kind === 'ADMIN_CREDIT' && !credit) {
    return 'Credit you gave';
  }
  return LABELS[kind];
}

export default function WalletPage() {
  const [fundsOpen, setFundsOpen] = useState(false);
  const { user } = useAuth();
  const canAddFunds = user?.role !== 'STAFF';
  const balance = useWalletBalance();
  const activity = useWalletActivity();

  const pendingKobo = Number(balance.data?.pending.amount ?? 0);

  return (
    <>
      <PageHeader
        eyebrow="Wallet"
        title="Your wallet"
        description={
          canAddFunds
            ? 'Top up once and every rental is paid automatically.'
            : 'Only an admin can add money to a staff wallet.'
        }
        actions={
          canAddFunds ? (
            <Button onClick={() => setFundsOpen(true)}>
              <Plus className="h-4 w-4" />
              Add funds
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-mint via-mint to-mint-deep p-6 text-white sm:p-8 shadow-float">
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-black/10 blur-3xl" />
            <div className="relative">
              <p className="text-sm text-white/75">Available balance</p>
              {balance.isLoading ? (
                <Skeleton className="mt-3 h-14 w-56 bg-white/20 bg-none" />
              ) : balance.isError ? (
                <p className="mt-2 text-lg">Balance unavailable right now</p>
              ) : (
                <p className="mt-1 animate-fade-in font-display text-4xl tabular sm:text-6xl">
                  {formatKobo(balance.data?.available.amount ?? 0, balance.data?.available.currency)}
                </p>
              )}
              {pendingKobo > 0 ? (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs">
                  <Clock className="h-3.5 w-3.5" />
                  {formatKobo(pendingKobo)} pending confirmation
                </p>
              ) : null}
              {canAddFunds ? (
                <Button
                  variant="secondary"
                  className="mt-8 border-transparent bg-white text-mint-deep hover:bg-ink"
                  onClick={() => setFundsOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Add funds
                </Button>
              ) : null}
            </div>
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Transactions" description="Top-ups, rentals and device charging, newest first." />
            {activity.isLoading ? (
              <SkeletonRows rows={5} />
            ) : activity.isError ? (
              <div className="p-6">
                <Alert
                  tone="danger"
                  title="We couldn't load your transactions"
                  action={
                    <Button size="sm" variant="secondary" onClick={() => void activity.refetch()}>
                      Retry
                    </Button>
                  }
                />
              </div>
            ) : !activity.data || activity.data.length === 0 ? (
              <EmptyState
                icon={<ReceiptText className="h-6 w-6" />}
                title="No transactions yet"
                description="Your top-ups and payments will appear here."
              />
            ) : (
              <ul className="stagger divide-y divide-line-soft">
                {activity.data.map((entry) => {
                  const credit = entry.direction === 'IN';
                  const Icon = credit ? ArrowDownLeft : ArrowUpRight;
                  return (
                    <li key={entry.id} className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-surface-2/60">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                          credit ? 'bg-mint/10 text-mint' : 'bg-ink-2 text-fog',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{activityLabel(entry.kind, credit)}</p>
                          <p className="text-sm text-mute">{formatDateTime(entry.occurredAt)}</p>
                        </div>
                        <p className={cn('mt-0.5 shrink-0 font-medium tabular sm:mt-0', credit ? 'text-mint-deep' : 'text-vellum')}>
                          {credit ? '+' : '−'}
                          {formatKobo(entry.amount.amount, entry.amount.currency)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card className="bg-surface-2 p-6">
            <h3 className="font-display text-xl">How your wallet works</h3>
            <ol className="mt-4 space-y-4 text-sm">
              {[
                canAddFunds ? 'Add funds by card or bank transfer.' : 'Ask an admin to add funds.',
                'The base charge is taken when a rental starts.',
                'Overdue fees are taken from the same balance.',
                'Keep a balance to avoid being blocked from new rentals.',
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface font-mono text-xs text-fog shadow-hairline">
                    {index + 1}
                  </span>
                  <span className="text-fog">{step}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="flex gap-3 p-6">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
            <p className="text-sm text-fog">
              Payments are processed by our licensed payment partner. Mezzo never sees or stores your card details.
            </p>
          </Card>
        </aside>
      </div>

      {fundsOpen ? <LazyAddFundsModal open onClose={() => setFundsOpen(false)} /> : null}
    </>
  );
}
