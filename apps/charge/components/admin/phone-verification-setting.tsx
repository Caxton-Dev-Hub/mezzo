'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import { Alert } from '../ui/alert';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Field, Textarea } from '../ui/field';
import { Modal } from '../ui/modal';
import { Skeleton } from '../ui/skeleton';
import { toast } from '../ui/toast';
import { queryKeys } from '@/hooks/queries';
import { getPhoneVerificationSetting, setPhoneVerificationRequired } from '@/lib/api-client';
import { errorMessage, formatDateTime } from '@/lib/utils';

export function PhoneVerificationSetting() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const query = useQuery({
    queryKey: queryKeys.phoneVerificationSetting,
    queryFn: getPhoneVerificationSetting,
  });

  const close = () => {
    setOpen(false);
    setReason('');
    setReasonError(undefined);
  };

  const mutation = useMutation({
    mutationFn: setPhoneVerificationRequired,
    onSuccess: async (setting) => {
      queryClient.setQueryData(queryKeys.phoneVerificationSetting, setting);
      toast.success(
        setting.phoneVerificationRequired
          ? 'Phone verification is required again'
          : 'Phone verification is waived for everyone',
      );
      close();
      await queryClient.invalidateQueries({ queryKey: queryKeys.rentalRequirements });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not change phone verification')),
  });

  if (query.isLoading) {
    return <Skeleton className="mb-6 h-24 rounded-2xl" />;
  }

  if (query.isError || !query.data) {
    return (
      <Alert tone="danger" title="Could not load the phone verification setting" className="mb-6">
        {errorMessage(query.error, 'Try again in a moment.')}
      </Alert>
    );
  }

  const { phoneVerificationRequired: required, updatedAt } = query.data;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!reason.trim()) {
      setReasonError('Give a reason for the audit log');
      return;
    }
    mutation.mutate({ required: !required, reason: reason.trim() });
  };

  return (
    <Card className="mb-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint/10 text-mint">
        <Phone className="h-5 w-5" />
      </div>
      <div className="flex-1">
        <p className="flex items-center gap-2 font-medium">
          Phone verification
          <Badge tone={required ? 'mint' : 'amber'} dot>
            {required ? 'Required' : 'Waived'}
          </Badge>
        </p>
        <p className="text-sm text-fog">
          {required
            ? 'Customers must verify their phone by SMS before they can rent.'
            : 'Customers can rent without verifying their phone. An approved ID is still required.'}
        </p>
        {updatedAt ? <p className="mt-1 text-xs text-mute">Last changed {formatDateTime(updatedAt)}</p> : null}
      </div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {required ? 'Waive for everyone' : 'Require again'}
      </Button>

      <Modal
        open={open}
        onClose={close}
        dismissible={!mutation.isPending}
        title={required ? 'Waive phone verification?' : 'Require phone verification?'}
        description={
          required
            ? 'Use this while SMS codes cannot be delivered.'
            : 'Customers who have not verified their phone will be blocked from renting until they do.'
        }
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Field label="Reason" htmlFor="phone-verification-reason" error={reasonError} hint="Recorded in the audit log.">
            <Textarea
              id="phone-verification-reason"
              rows={2}
              maxLength={2000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={required ? 'e.g. Waiting for Termii to approve our sender ID' : 'e.g. Sender ID approved'}
              aria-invalid={Boolean(reasonError)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {required ? 'Waive for everyone' : 'Require again'}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
