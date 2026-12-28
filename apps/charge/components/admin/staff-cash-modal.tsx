'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffCashDetail, StaffCashSummary } from '@mezzo/shared-types';
import { Banknote } from 'lucide-react';
import { StaffCashHistory } from '../staff-cash-history';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Field, Input } from '../ui/field';
import { Modal } from '../ui/modal';
import { SkeletonRows } from '../ui/skeleton';
import { toast } from '../ui/toast';
import { queryKeys } from '@/hooks/queries';
import { confirmCashHandover, getStaffCash } from '@/lib/api-client';
import { formatKobo, parseNairaToKobo } from '@/lib/money';
import { errorMessage } from '@/lib/utils';

function useSaveStaffCash(staffId: string) {
  const queryClient = useQueryClient();
  return async (detail: StaffCashDetail) => {
    queryClient.setQueryData(queryKeys.staffCashDetail(staffId), detail);
    await queryClient.invalidateQueries({ queryKey: queryKeys.staffCash });
  };
}

function HandoverForm({ staff }: { staff: StaffCashSummary }) {
  const save = useSaveStaffCash(staff.staffId);
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const mutation = useMutation({
    mutationFn: (kobo: number) => {
      idempotencyKeyRef.current ??= crypto.randomUUID();
      return confirmCashHandover(staff.staffId, {
        amount: { amount: kobo, currency: 'NGN' },
        reference: reference.trim(),
        idempotencyKey: idempotencyKeyRef.current,
      });
    },
    onSuccess: async (detail, kobo) => {
      idempotencyKeyRef.current = null;
      setAmount('');
      setReference('');
      toast.success(`${formatKobo(kobo)} received. ${formatKobo(detail.held.amount)} still held`);
      await save(detail);
    },
    onError: (err) => setError(errorMessage(err, 'Could not confirm the handover')),
  });

  const change = (apply: () => void) => {
    apply();
    idempotencyKeyRef.current = null;
    setError(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const kobo = parseNairaToKobo(amount);
    if (kobo === null || kobo === 0) {
      setError('Enter the amount you received.');
    } else if (kobo > staff.held.amount) {
      setError(`They only hold ${formatKobo(staff.held.amount)}.`);
    } else if (!reference.trim()) {
      setError('Say how you received the money.');
    } else {
      mutation.mutate(kobo);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-line p-4" noValidate>
      <h3 className="text-sm font-medium">Confirm handover</h3>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Field label="Amount received (₦)" htmlFor="handover-amount" hint="Only what you counted or saw in the bank">
        <Input
          id="handover-amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(event) => change(() => setAmount(event.target.value))}
        />
      </Field>
      <Field label="How it was received" htmlFor="handover-reference">
        <Input
          id="handover-reference"
          maxLength={200}
          placeholder="e.g. Cash or bank reference"
          value={reference}
          onChange={(event) => change(() => setReference(event.target.value))}
        />
      </Field>
      <Button type="submit" loading={mutation.isPending} disabled={staff.held.amount === 0}>
        Confirm handover
      </Button>
    </form>
  );
}

export function StaffCashModal({ staff, onClose }: { staff: StaffCashSummary; onClose: () => void }) {
  const detail = useQuery({
    queryKey: queryKeys.staffCashDetail(staff.staffId),
    queryFn: () => getStaffCash(staff.staffId),
  });
  const current = detail.data ?? staff;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<Banknote className="h-5 w-5" />}
      title={`${formatKobo(current.held.amount)} held`}
      description={`${staff.email} · ${formatKobo(current.available.amount)} left to sell · owes ${formatKobo(current.owed.amount)} in total`}
    >
      <div className="space-y-6">
        <HandoverForm staff={current} />
        {detail.data ? (
          <StaffCashHistory topups={detail.data.topups} handovers={detail.data.handovers} />
        ) : detail.isError ? (
          <Alert tone="danger" title="Could not load the history">
            {errorMessage(detail.error, 'Try again in a moment.')}
          </Alert>
        ) : (
          <SkeletonRows rows={4} />
        )}
      </div>
    </Modal>
  );
}
