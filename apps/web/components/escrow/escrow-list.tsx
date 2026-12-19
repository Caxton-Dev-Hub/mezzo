import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { EscrowDetailResponse, EscrowRole } from '@mezzo/shared-types';
import { formatMoney } from '../../lib/money';
import { formatDateTime } from '../../lib/format-date';
import { EscrowStateBadge } from './escrow-state-badge';

const ROLE_LABELS: Record<EscrowRole, string> = {
  BUYER: 'You are buying',
  SELLER: 'You are selling',
};

interface EscrowListProps {
  escrows: EscrowDetailResponse[];
  currentUserId: string;
}

export function EscrowList({ escrows, currentUserId }: EscrowListProps) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-medium text-vellum">Escrows</h2>
      <ul className="divide-y divide-line-soft overflow-hidden rounded-xl border border-line-soft bg-surface shadow-card">
        {escrows.map((escrow) => {
          const role = escrow.parties.find((party) => party.userId === currentUserId)?.role;
          return (
            <li key={escrow.id}>
              <Link
                href={`/escrow/${escrow.id}`}
                className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-surface-2/70 sm:px-5"
              >
                <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <p className="min-w-0 truncate text-sm font-medium text-vellum">
                        {escrow.terms?.itemDescription ?? 'Untitled escrow'}
                      </p>
                      <EscrowStateBadge state={escrow.state} />
                    </div>
                    <p className="mt-1 text-[13px] text-mute">
                      <span className="font-mono text-[12px] text-fog">{escrow.code}</span>
                      {role ? ` · ${ROLE_LABELS[role]}` : ''}
                      <span className="hidden sm:inline">
                        {' '}
                        · Updated {formatDateTime(escrow.updatedAt)}
                      </span>
                    </p>
                  </div>
                  {escrow.terms ? (
                    <span className="mt-1.5 block shrink-0 font-mono tabular text-sm text-vellum sm:mt-0">
                      {formatMoney(escrow.terms.price.amount, escrow.terms.price.currency)}
                    </span>
                  ) : null}
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-mute transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
