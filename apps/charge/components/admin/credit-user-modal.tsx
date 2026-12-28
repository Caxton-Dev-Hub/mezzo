'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { UserSearchInput } from '../user-search-input';
import { Button } from '../ui/button';
import { Field, Input, Select, Textarea } from '../ui/field';
import { Modal } from '../ui/modal';
import { toast } from '../ui/toast';
import { queryKeys, useWalletBalance } from '@/hooks/queries';
import { creditUserAccount, type UserSearchResult } from '@/lib/api-client';
import { formatKobo, parseNairaToKobo } from '@/lib/money';
import { errorMessage } from '@/lib/utils';

const MAX_CREDIT_KOBO = 10_000_000;

interface Errors {
  user?: string;
  amount?: string;
  reason?: string;
}

export function CreditUserModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const wallet = useWalletBalance();
  const available = wallet.data?.available.amount;
  const [role, setRole] = useState<'USER' | 'STAFF'>('USER');
  const [search, setSearch] = useState('');
  const [user, setUser] = useState<UserSearchResult | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const idempotencyKeyRef = useRef<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const mutation = useMutation({
    mutationFn: ({ userId, kobo }: { userId: string; kobo: number }) => {
      idempotencyKeyRef.current ??= crypto.randomUUID();
      return creditUserAccount(userId, {
        amount: kobo,
        reason: reason.trim(),
        idempotencyKey: idempotencyKeyRef.current,
      });
    },
    onSuccess: async (_, { kobo }) => {
      idempotencyKeyRef.current = null;
      toast.success(`Credited ${formatKobo(kobo)} to ${user?.email ?? 'the user'}`);
      await Promise.all(
        [queryKeys.dashboard, queryKeys.staffCash, queryKeys.wallet, queryKeys.walletActivity].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not credit the account')),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const kobo = parseNairaToKobo(amount);
    const next: Errors = {};
    if (!user || user.email !== search.trim()) {
      next.user = 'Pick a user from the search results';
    }
    if (kobo === null || kobo < 100) {
      next.amount = 'Enter at least ₦1';
    } else if (kobo > MAX_CREDIT_KOBO) {
      next.amount = `The most you can credit at once is ${formatKobo(MAX_CREDIT_KOBO)}`;
    } else if (available !== undefined && kobo > available) {
      next.amount = `Your wallet only has ${formatKobo(available)}. Add money to it first`;
    }
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      next.reason = 'Give a reason of at least 10 characters';
    } else if (trimmed.length > 500) {
      next.reason = 'Keep the reason under 500 characters';
    }
    setErrors(next);
    if (Object.keys(next).length === 0 && user && kobo !== null) {
      mutation.mutate({ userId: user.id, kobo });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!mutation.isPending}
      icon={<Wallet className="h-5 w-5" />}
      title="Credit a user"
      description="Moves money from your wallet to a customer or staff wallet. They get an email, plus a text if their phone is verified."
    >
      <form id="credit-user" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Account type" htmlFor="credit-role">
          <Select
            id="credit-role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value === 'STAFF' ? 'STAFF' : 'USER');
              setSearch('');
              setUser(null);
            }}
          >
            <option value="USER">Customer</option>
            <option value="STAFF">Staff</option>
          </Select>
        </Field>
        {role === 'STAFF' ? (
          <p className="text-sm text-fog">They will owe you this amount. Confirm the cash under Staff cash when they hand it over.</p>
        ) : null}
        <UserSearchInput
          id="credit-user-email"
          role={role}
          label="User"
          hint="Search by email"
          value={search}
          onChange={setSearch}
          onSelect={setUser}
          error={errors.user}
        />
        <Field label="Amount (₦)" htmlFor="credit-amount" error={errors.amount} hint={
            available === undefined
              ? 'Up to ₦100,000 per credit'
              : `Your wallet has ${formatKobo(available)}. Up to ₦100,000 per credit`
          }>
          <Input
            id="credit-amount"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={Boolean(errors.amount)}
          />
        </Field>
        <Field label="Reason" htmlFor="credit-reason" error={errors.reason} hint={`${reason.trim().length}/500`}>
          <Textarea
            id="credit-reason"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. Refund for faulty powerbank #12"
            aria-invalid={Boolean(errors.reason)}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Credit account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
