import type { RentalResponse } from './api-client';

interface RentalTimeline {
  isOpen: boolean;
  isOverdue: boolean;
  progress: number;
  remainingMs: number;
  overdueMs: number;
}

export function isOpenRental(rental: Pick<RentalResponse, 'status'>): boolean {
  return rental.status === 'ACTIVE' || rental.status === 'OVERDUE';
}

export function rentalTimeline(
  rental: Pick<RentalResponse, 'status' | 'startedAt' | 'dueAt'>,
  now: number,
): RentalTimeline {
  const start = new Date(rental.startedAt).getTime();
  const due = new Date(rental.dueAt).getTime();
  const isOpen = isOpenRental(rental);
  const span = Math.max(1, due - start);
  const elapsed = Math.min(Math.max(0, now - start), span);
  const isOverdue = isOpen && (rental.status === 'OVERDUE' || now > due);
  return {
    isOpen,
    isOverdue,
    progress: isOpen ? elapsed / span : 1,
    remainingMs: isOpen ? Math.max(0, due - now) : 0,
    overdueMs: isOverdue ? Math.max(0, now - due) : 0,
  };
}
