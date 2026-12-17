import { Badge, type BadgeTone } from './ui/badge';
import type { RentalStatus } from '@/lib/api-client';

const STATUS: Record<RentalStatus, { tone: BadgeTone; label: string; pulse: boolean }> = {
  ACTIVE: { tone: 'mint', label: 'Active', pulse: true },
  OVERDUE: { tone: 'amber', label: 'Overdue', pulse: true },
  RETURNED: { tone: 'neutral', label: 'Returned', pulse: false },
  UNRETURNED: { tone: 'danger', label: 'Unreturned', pulse: false },
};

export function RentalStatusBadge({ status }: { status: RentalStatus }) {
  const { tone, label, pulse } = STATUS[status];
  return (
    <Badge tone={tone} dot pulse={pulse}>
      {label}
    </Badge>
  );
}
