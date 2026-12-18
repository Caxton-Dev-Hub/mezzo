import type { EscrowState } from '@mezzo/shared-types';
import { ESCROW_STATE_LABELS } from '../../lib/escrow-state-labels';
import { cn } from '../../lib/utils';

type Tone = 'neutral' | 'waiting' | 'active' | 'success' | 'danger';

const STATE_TONES: Record<EscrowState, Tone> = {
  DRAFT: 'neutral',
  PENDING_COUNTERPARTY: 'waiting',
  AGREED: 'waiting',
  FUNDED: 'active',
  SHIPPED: 'active',
  DELIVERED: 'active',
  RELEASED: 'success',
  DISPUTED: 'danger',
  RESOLVED_RELEASE: 'active',
  RESOLVED_REFUND: 'active',
  REFUNDED: 'success',
  CANCELLED: 'neutral',
  EXPIRED: 'neutral',
};

const TONE_CLASSES: Record<Tone, { badge: string; dot: string }> = {
  neutral: { badge: 'border-line bg-surface-2 text-fog', dot: 'bg-mute' },
  waiting: { badge: 'border-seller/20 bg-seller/8 text-seller-deep', dot: 'bg-seller' },
  active: { badge: 'border-buyer/20 bg-buyer/8 text-buyer-deep', dot: 'bg-buyer' },
  success: { badge: 'border-mint/20 bg-mint/8 text-mint-deep', dot: 'bg-mint' },
  danger: { badge: 'border-danger/25 bg-danger/8 text-danger-deep', dot: 'bg-danger' },
};

interface EscrowStateBadgeProps {
  state: EscrowState;
  className?: string;
}

export function EscrowStateBadge({ state, className }: EscrowStateBadgeProps) {
  const tone = TONE_CLASSES[STATE_TONES[state]];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-medium',
        tone.badge,
        className,
      )}
    >
      <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full', tone.dot)} />
      {ESCROW_STATE_LABELS[state]}
    </span>
  );
}
