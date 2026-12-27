'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Banknote, PackageCheck } from 'lucide-react';
import { Button } from './ui/button';
import { Modal } from './ui/modal';
import { Field, Textarea } from './ui/field';
import { toast } from './ui/toast';
import { chargeReplacement, checkin, markRentalUnreturned, type RentalResponse } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { useInvalidateRentalData } from '@/hooks/queries';
import { errorMessage, shortRef } from '@/lib/utils';

type Action = 'checkin' | 'unreturned' | 'replacement';

const COPY: Record<Action, { title: string; description: string; confirm: string; success: string }> = {
  checkin: {
    title: 'Check in powerbank',
    description: 'Confirm the powerbank is back in the shop. This closes the rental and puts the unit on charge. Mark it charged when it is full to rent it out again.',
    confirm: 'Check in',
    success: 'Powerbank checked in',
  },
  unreturned: {
    title: 'Mark as unreturned',
    description: 'Use this when the customer has not brought the powerbank back. The unit is taken out of circulation.',
    confirm: 'Mark unreturned',
    success: 'Rental marked as unreturned',
  },
  replacement: {
    title: 'Charge replacement cost',
    description: "Charges the powerbank's replacement price to the customer's wallet. This moves money and is recorded in the audit log.",
    confirm: 'Charge customer',
    success: 'Replacement cost charged',
  },
};

async function run(action: Action, rentalId: string, reason: string): Promise<void> {
  const note = reason.trim() || undefined;
  if (action === 'checkin') {
    await checkin(rentalId);
  } else if (action === 'unreturned') {
    await markRentalUnreturned(rentalId, note);
  } else {
    await chargeReplacement(rentalId, note);
  }
}

export function RentalActions({ rental, compact = false }: { rental: RentalResponse; compact?: boolean }) {
  const { isStaff, isAdmin } = useAuth();
  const invalidate = useInvalidateRentalData();
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: (selected: Action) => run(selected, rental.id, reason),
    onSuccess: async (_data, selected) => {
      toast.success(`${COPY[selected].success} · #${shortRef(rental.id)}`);
      setAction(null);
      setReason('');
      await invalidate();
    },
    onError: (error) => toast.error(errorMessage(error, 'The action failed. Please try again.')),
  });

  if (!isStaff) {
    return null;
  }

  const open = rental.status === 'ACTIVE' || rental.status === 'OVERDUE';
  const size = compact ? 'sm' : 'md';

  return (
    <>
      <div className={compact ? 'flex flex-wrap justify-end gap-2' : 'flex flex-col gap-2'}>
        {open ? (
          <Button size={size} onClick={() => setAction('checkin')}>
            <PackageCheck className="h-4 w-4" />
            Check in
          </Button>
        ) : null}
        {rental.status === 'OVERDUE' ? (
          <Button size={size} variant="danger-soft" onClick={() => setAction('unreturned')}>
            <AlertTriangle className="h-4 w-4" />
            Mark unreturned
          </Button>
        ) : null}
        {isAdmin && rental.status === 'UNRETURNED' ? (
          <Button size={size} variant="danger-soft" onClick={() => setAction('replacement')}>
            <Banknote className="h-4 w-4" />
            Charge replacement
          </Button>
        ) : null}
      </div>

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        dismissible={!mutation.isPending}
        title={action ? COPY[action].title : ''}
        description={action ? COPY[action].description : undefined}
        footer={
          action ? (
            <>
              <Button variant="secondary" onClick={() => setAction(null)} disabled={mutation.isPending}>
                Cancel
              </Button>
              <Button
                variant={action === 'checkin' ? 'primary' : 'danger'}
                loading={mutation.isPending}
                onClick={() => mutation.mutate(action)}
              >
                {COPY[action].confirm}
              </Button>
            </>
          ) : null
        }
      >
        <p className="text-sm text-fog">
          Rental <span className="font-mono text-vellum">#{shortRef(rental.id)}</span>
        </p>
        {action && action !== 'checkin' ? (
          <Field label="Note (optional)" htmlFor="rental-action-reason" className="mt-4">
            <Textarea
              id="rental-action-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="What happened?"
            />
          </Field>
        ) : null}
      </Modal>
    </>
  );
}
