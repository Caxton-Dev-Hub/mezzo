'use client';

import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { Skeleton } from './ui/skeleton';
import { useWalletBalance } from '@/hooks/queries';
import { formatKobo } from '@/lib/money';

export function WalletBalanceChip() {
  const { data, isLoading } = useWalletBalance();

  return (
    <Link
      href="/wallet"
      className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 shadow-hairline transition-colors hover:border-mint/40"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mint/10 text-mint">
        <Wallet className="h-4 w-4" />
      </span>
      <span className="text-left">
        <span className="block text-[11px] uppercase tracking-wider text-mute">Wallet</span>
        {isLoading || !data ? (
          <Skeleton className="mt-1 h-4 w-20" />
        ) : (
          <span className="block font-medium tabular transition-colors group-hover:text-mint-deep">
            {formatKobo(data.available.amount, data.available.currency)}
          </span>
        )}
      </span>
    </Link>
  );
}
