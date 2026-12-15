'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, IdCard, Phone, X } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardBody } from '../ui/card';
import { Field, Textarea } from '../ui/field';
import { Modal } from '../ui/modal';
import { Skeleton } from '../ui/skeleton';
import { toast } from '../ui/toast';
import {
  approveVerification,
  getVerificationPhotoUrl,
  rejectVerification,
  type VerificationResponse,
} from '@/lib/api-client';
import { errorMessage, formatDateTime, shortRef } from '@/lib/utils';

type Decision = 'approve' | 'reject';

const STATUS_TONE = { PENDING: 'amber', APPROVED: 'mint', REJECTED: 'danger' } as const;

function IdPhoto({ verificationId }: { verificationId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    getVerificationPhotoUrl(verificationId)
      .then((result) => {
        objectUrl = result;
        if (cancelled) {
          URL.revokeObjectURL(result);
        } else {
          setUrl(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [verificationId]);

  if (failed) {
    return <p className="rounded-xl bg-surface-2 p-6 text-center text-sm text-fog">The ID photo could not be loaded.</p>;
  }
  if (!url) {
    return <Skeleton className="aspect-[4/3] w-full rounded-xl" />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="Submitted ID document" className="w-full animate-fade-in rounded-xl border border-line object-contain" />
  );
}

export function VerificationRow({ verification }: { verification: VerificationResponse }) {
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [viewing, setViewing] = useState(false);
  const [notes, setNotes] = useState('');

  const mutation = useMutation({
    mutationFn: (choice: Decision) =>
      choice === 'approve'
        ? approveVerification(verification.id, notes.trim() || undefined)
        : rejectVerification(verification.id, notes.trim() || undefined),
    onSuccess: async (_, choice) => {
      toast.success(`${verification.fullName} ${choice === 'approve' ? 'approved' : 'rejected'}`);
      setDecision(null);
      await queryClient.invalidateQueries({ queryKey: ['verifications'] });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not save the decision')),
  });

  const pending = verification.status === 'PENDING';

  return (
    <Card>
      <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{verification.fullName}</p>
            <Badge tone={STATUS_TONE[verification.status]}>{verification.status.toLowerCase()}</Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fog">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" />
              {verification.phoneNumber}
            </span>
            <span>User {shortRef(verification.userId)}</span>
            <span>Submitted {formatDateTime(verification.submittedAt)}</span>
          </div>
          {verification.reviewNotes ? (
            <p className="mt-2 text-sm text-fog">Note: {verification.reviewNotes}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setViewing(true)}>
            <IdCard className="h-4 w-4" />
            View ID
          </Button>
          {pending ? (
            <>
              <Button variant="danger-soft" size="sm" onClick={() => setDecision('reject')}>
                <X className="h-4 w-4" />
                Reject
              </Button>
              <Button size="sm" onClick={() => setDecision('approve')}>
                <Check className="h-4 w-4" />
                Approve
              </Button>
            </>
          ) : null}
        </div>
      </CardBody>

      {viewing ? (
        <Modal open onClose={() => setViewing(false)} size="lg" title={verification.fullName} description="Submitted ID document">
          <IdPhoto verificationId={verification.id} />
        </Modal>
      ) : null}

      <Modal
        open={decision !== null}
        onClose={() => setDecision(null)}
        dismissible={!mutation.isPending}
        title={decision === 'approve' ? `Approve ${verification.fullName}?` : `Reject ${verification.fullName}?`}
        description={
          decision === 'approve'
            ? 'They will be able to rent powerbanks straight away.'
            : 'They will need to submit a new verification before renting.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              variant={decision === 'reject' ? 'danger' : 'primary'}
              loading={mutation.isPending}
              onClick={() => decision && mutation.mutate(decision)}
            >
              {decision === 'approve' ? 'Approve' : 'Reject'}
            </Button>
          </>
        }
      >
        <Field label="Note" hint="Optional. Saved with the review." htmlFor={`notes-${verification.id}`}>
          <Textarea
            id={`notes-${verification.id}`}
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={decision === 'reject' ? 'e.g. Photo is blurry' : ''}
          />
        </Field>
      </Modal>
    </Card>
  );
}
