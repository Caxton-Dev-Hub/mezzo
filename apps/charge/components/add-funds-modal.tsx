'use client';

import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { FUND_WALLET_MAX_KOBO, FUND_WALLET_MIN_KOBO, fundWalletSchema } from '@mezzo/shared-types';
import { Lock, Plus } from 'lucide-react';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Alert } from './ui/alert';
import { fundWallet } from '@/lib/api-client';
import { formatKoboCompact, parseNairaToKobo } from '@/lib/money';
import { cn, errorMessage } from '@/lib/utils';

const QUICK_AMOUNTS = [500_00, 1_000_00, 2_000_00, 5_000_00];

interface AddFundsModalProps {
  open: boolean;
  onClose: () => void;
}

export function AddFundsModal({ open, onClose }: AddFundsModalProps) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fundMutation = useMutation({
    mutationFn: fundWallet,
    onSuccess: ({ authorizationUrl }) => {
      window.location.assign(authorizationUrl);
    },
    onError: (err) => setError(errorMessage(err, 'Could not start the payment. Please try again.')),
  });

  const kobo = parseNairaToKobo(amount);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (kobo === null || kobo <= 0) {
      setError('Enter a valid amount.');
      return;
    }
    const parsed = fundWalletSchema.safeParse({ amountKobo: kobo });
    if (!parsed.success) {
      setError(
        `Amount must be between ${formatKoboCompact(FUND_WALLET_MIN_KOBO)} and ${formatKoboCompact(FUND_WALLET_MAX_KOBO)}.`,
      );
      return;
    }
    setError(null);
    fundMutation.mutate(parsed.data);
  };

  const busy = fundMutation.isPending || fundMutation.isSuccess;

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!busy}
      title="Add funds"
      description="Top up your wallet to pay for rentals."
      icon={<Plus className="h-5 w-5" />}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="fund-amount" className="mb-1.5 block text-sm font-medium">
            Amount
          </label>
          <div className="flex items-center rounded-xl border border-line bg-surface px-4 shadow-hairline focus-within:border-mint focus-within:ring-4 focus-within:ring-mint/10">
            <span className="font-display text-3xl text-mute">₦</span>
            <input
              id="fund-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              onChange={(event) => {
                if (/^[\d,]*\.?\d{0,2}$/.test(event.target.value)) {
                  setAmount(event.target.value);
                  setError(null);
                }
              }}
              placeholder="0"
              disabled={busy}
              autoFocus
              className="w-full bg-transparent px-2 py-3 font-display text-3xl tabular outline-none placeholder:text-line-strong"
            />
          </div>
          <p className="mt-1.5 text-xs text-mute">
            Between {formatKoboCompact(FUND_WALLET_MIN_KOBO)} and {formatKoboCompact(FUND_WALLET_MAX_KOBO)}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {QUICK_AMOUNTS.map((value) => (
            <button
              key={value}
              type="button"
              disabled={busy}
              onClick={() => {
                setAmount(String(value / 100));
                setError(null);
              }}
              className={cn(
                'rounded-lg border py-2 text-sm font-medium transition-colors',
                kobo === value
                  ? 'border-mint bg-mint/5 text-mint-deep'
                  : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2',
              )}
            >
              {formatKoboCompact(value)}
            </button>
          ))}
        </div>

        {error ? <Alert tone="danger">{error}</Alert> : null}

        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!amount}>
          {busy ? 'Redirecting to payment…' : kobo ? `Pay ${formatKoboCompact(kobo)}` : 'Continue to payment'}
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-xs text-mute">
          <Lock className="h-3 w-3" />
          Secure checkout. Your wallet is credited once payment is confirmed.
        </p>
        <p className="text-center text-xs text-mute">
          The payment processor&apos;s fee is taken from your deposit, so your wallet receives slightly
          less than you pay.
        </p>
      </form>
    </Modal>
  );
}
