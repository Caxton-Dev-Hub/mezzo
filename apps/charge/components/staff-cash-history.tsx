import type { CashHandoverResponse, CashTopupResponse } from '@mezzo/shared-types';
import { formatKobo } from '@/lib/money';
import { formatDateTime } from '@/lib/utils';

interface HistoryEntry {
  id: string;
  title: string;
  detail: string;
  amount: string;
  createdAt: string;
}

function HistoryList({ title, empty, entries }: { title: string; empty: string; entries: HistoryEntry[] }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-mute">{empty}</p>
      ) : (
        <ul className="divide-y divide-line-soft rounded-xl border border-line">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{entry.title}</p>
                <p className="text-xs text-mute">
                  {formatDateTime(entry.createdAt)} · {entry.detail}
                </p>
              </div>
              <p className="shrink-0 font-medium tabular">{entry.amount}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface StaffCashHistoryProps {
  topups: CashTopupResponse[];
  handovers: CashHandoverResponse[];
}

export function StaffCashHistory({ topups, handovers }: StaffCashHistoryProps) {
  return (
    <div className="space-y-6">
      <HistoryList
        title="Latest top-ups"
        empty="No cash taken yet."
        entries={topups.map((topup) => ({
          id: topup.id,
          title: topup.customerEmail ?? 'Unknown customer',
          detail:
            topup.debtCollected.amount > 0
              ? `${formatKobo(topup.debtCollected.amount)} paid off a debt`
              : 'Added to wallet',
          amount: formatKobo(topup.amount.amount),
          createdAt: topup.createdAt,
        }))}
      />
      <HistoryList
        title="Latest handovers"
        empty="No cash handed over yet."
        entries={handovers.map((handover) => ({
          id: handover.id,
          title: handover.reference,
          detail: `Confirmed by ${handover.confirmedBy ?? 'an admin'}`,
          amount: formatKobo(handover.amount.amount),
          createdAt: handover.createdAt,
        }))}
      />
    </div>
  );
}
