import { describe, expect, it } from 'vitest';
import { isOpenRental, rentalTimeline } from '../lib/rental';

const startedAt = '2026-01-01T00:00:00.000Z';
const dueAt = '2026-01-02T00:00:00.000Z';
const start = Date.parse(startedAt);
const HOUR = 3_600_000;

describe('isOpenRental', () => {
  it('treats active and overdue rentals as open', () => {
    expect(isOpenRental({ status: 'ACTIVE' })).toBe(true);
    expect(isOpenRental({ status: 'OVERDUE' })).toBe(true);
    expect(isOpenRental({ status: 'RETURNED' })).toBe(false);
    expect(isOpenRental({ status: 'UNRETURNED' })).toBe(false);
  });
});

describe('rentalTimeline', () => {
  it('reports progress and time left during the window', () => {
    const timeline = rentalTimeline({ status: 'ACTIVE', startedAt, dueAt }, start + 6 * HOUR);
    expect(timeline).toEqual({ isOpen: true, isOverdue: false, progress: 0.25, remainingMs: 18 * HOUR, overdueMs: 0 });
  });

  it('flags an active rental as overdue once past due, before the backend catches up', () => {
    const timeline = rentalTimeline({ status: 'ACTIVE', startedAt, dueAt }, start + 26 * HOUR);
    expect(timeline.isOverdue).toBe(true);
    expect(timeline.progress).toBe(1);
    expect(timeline.remainingMs).toBe(0);
    expect(timeline.overdueMs).toBe(2 * HOUR);
  });

  it('honours the backend overdue status', () => {
    expect(rentalTimeline({ status: 'OVERDUE', startedAt, dueAt }, start + HOUR).isOverdue).toBe(true);
  });

  it('closes out returned rentals', () => {
    expect(rentalTimeline({ status: 'RETURNED', startedAt, dueAt }, start + 30 * HOUR)).toEqual({
      isOpen: false,
      isOverdue: false,
      progress: 1,
      remainingMs: 0,
      overdueMs: 0,
    });
  });
});
