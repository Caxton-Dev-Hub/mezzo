'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Field, Textarea } from '../ui/field';
import { Skeleton } from '../ui/skeleton';
import { toast } from '../ui/toast';
import { queryKeys, useCustomer } from '@/hooks/queries';
import { setPhoneWaiver } from '@/lib/api-client';
import { errorMessage } from '@/lib/utils';

export function PhoneWaiverControl({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const customer = useCustomer(userId);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const waived = customer.data?.phoneVerificationWaived ?? false;

  const mutation = useMutation({
    mutationFn: () => setPhoneWaiver(userId, { waived: !waived, reason: reason.trim() }),
    onSuccess: (identity) => {
      queryClient.setQueryData(queryKeys.customer(userId), identity);
      toast.success(
        identity.phoneVerificationWaived
          ? 'Phone verification waived for this user'
          : 'This user must verify their phone again',
      );
      setConfirming(false);
      setReason('');
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not change phone verification')),
  });

  if (customer.isLoading) {
    return <Skeleton className="h-9 w-48" />;
  }
  if (!customer.data) {
    return <p className="text-sm text-danger">Could not load the phone status.</p>;
  }
  if (customer.data.phoneVerified && !waived) {
    return (
      <Badge tone="mint" dot>
        Phone verified
      </Badge>
    );
  }

  const action = waived ? 'Require again' : 'Waive for this user';

  if (!confirming) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={waived ? 'neutral' : 'amber'} dot>
          {waived ? 'Waived' : 'Not verified'}
        </Badge>
        <Button type="button" size="sm" variant="secondary" onClick={() => setConfirming(true)}>
          {action}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
      <Field label="Reason (recorded in the audit log)" htmlFor="phone-waiver-reason">
        <Textarea
          id="phone-waiver-reason"
          rows={2}
          maxLength={2000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => setConfirming(false)} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="button" size="sm" loading={mutation.isPending} disabled={!reason.trim()} onClick={() => mutation.mutate()}>
          {action}
        </Button>
      </div>
    </div>
  );
}
