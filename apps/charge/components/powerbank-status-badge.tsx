import { PowerbankStatus } from '@mezzo/shared-types';
import { Badge, type BadgeTone } from './ui/badge';
import { titleCase } from '@/lib/utils';

const TONES: Record<PowerbankStatus, BadgeTone> = {
  [PowerbankStatus.AVAILABLE]: 'mint',
  [PowerbankStatus.RENTED]: 'blue',
  [PowerbankStatus.OVERDUE]: 'amber',
  [PowerbankStatus.MAINTENANCE]: 'neutral',
  [PowerbankStatus.CHARGING]: 'amber',
  [PowerbankStatus.UNRETURNED]: 'danger',
  [PowerbankStatus.LOST]: 'danger',
};

export function PowerbankStatusBadge({ status }: { status: PowerbankStatus }) {
  return (
    <Badge tone={TONES[status]} dot>
      {titleCase(status)}
    </Badge>
  );
}
