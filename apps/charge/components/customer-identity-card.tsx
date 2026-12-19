'use client';

import { useState } from 'react';
import { Pencil, UserRound } from 'lucide-react';
import type { CustomerIdentity } from '@mezzo/shared-types';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { formatDateTime } from '@/lib/utils';

interface CustomerIdentityCardProps {
  identity: CustomerIdentity;
  onEdit?: () => void;
}

export function CustomerIdentityCard({ identity, onEdit }: CustomerIdentityCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const { record } = identity;

  if (!record) {
    return null;
  }

  const details = [
    { label: 'Address', value: record.address },
    { label: 'Landmark', value: record.landmark },
    { label: 'Phone', value: identity.phone },
    { label: 'Alternative phone', value: record.alternativePhone },
    {
      label: 'Next of kin',
      value: [record.nextOfKinName, record.nextOfKinPhone].filter(Boolean).join(' · ') || null,
    },
    { label: 'Workplace or school', value: record.workplace },
    { label: 'Staff notes', value: record.notes },
  ].filter((item) => item.value);

  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        {failedUrl === record.photoUrl ? (
          <div className="flex h-36 w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-xl bg-ink-2 text-center text-xs text-fog">
            <UserRound className="h-8 w-8" />
            Photo could not be loaded
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={record.photoUrl}
            alt={`Staff photo of ${record.fullName ?? identity.email}`}
            onError={() => setFailedUrl(record.photoUrl)}
            className="h-36 w-36 shrink-0 rounded-xl border border-line object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="break-words font-medium">{record.fullName ?? identity.email}</p>
          {record.fullName ? <p className="break-words text-sm text-fog">{identity.email}</p> : null}
          <div className="mt-2">
            <Badge tone={identity.phoneVerified ? 'mint' : identity.phoneVerificationWaived ? 'neutral' : 'amber'} dot>
              {identity.phoneVerified
                ? 'Phone verified'
                : identity.phoneVerificationWaived
                  ? 'Phone check waived'
                  : 'Phone not verified'}
            </Badge>
          </div>
          <dl className="mt-3 space-y-2 text-sm">
            {details.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-mute">{label}</dt>
                <dd className="whitespace-pre-line break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
        <p className="text-xs text-mute">
          Taken {formatDateTime(record.capturedAt)}
          {record.capturedBy ? ` by ${record.capturedBy}` : ''}
        </p>
        {onEdit ? (
          <Button type="button" size="sm" variant="secondary" onClick={onEdit}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
        ) : null}
      </div>
    </div>
  );
}
