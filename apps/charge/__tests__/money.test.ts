import { describe, expect, it } from 'vitest';
import { formatKobo, formatKoboCompact, koboToNairaInput, parseNairaToKobo } from '../lib/money';

describe('formatKobo', () => {
  it('formats integer kobo as naira with two decimals', () => {
    expect(formatKobo(60000)).toBe('₦600.00');
    expect(formatKobo('123456789')).toBe('₦1,234,567.89');
    expect(formatKobo(5)).toBe('₦0.05');
  });

  it('keeps the sign for negative amounts', () => {
    expect(formatKobo(-250)).toBe('-₦2.50');
  });

  it('falls back to the currency code for unknown currencies', () => {
    expect(formatKobo(100, 'USD')).toBe('USD 1.00');
  });

  it('treats non-numeric input as zero', () => {
    expect(formatKobo('abc')).toBe('₦0.00');
  });
});

describe('formatKoboCompact', () => {
  it('drops the fraction for whole naira', () => {
    expect(formatKoboCompact(500000)).toBe('₦5,000');
  });

  it('keeps the fraction when there is one', () => {
    expect(formatKoboCompact(150)).toBe('₦1.50');
  });
});

describe('parseNairaToKobo', () => {
  it('parses whole and fractional naira without floating point drift', () => {
    expect(parseNairaToKobo('1')).toBe(100);
    expect(parseNairaToKobo('0.1')).toBe(10);
    expect(parseNairaToKobo('19.99')).toBe(1999);
    expect(parseNairaToKobo(' 1,500.5 ')).toBe(150050);
  });

  it('rejects malformed input', () => {
    expect(parseNairaToKobo('')).toBeNull();
    expect(parseNairaToKobo('1.234')).toBeNull();
    expect(parseNairaToKobo('-5')).toBeNull();
    expect(parseNairaToKobo('1e3')).toBeNull();
    expect(parseNairaToKobo('abc')).toBeNull();
  });

  it('round-trips with koboToNairaInput', () => {
    for (const kobo of [0, 1, 10, 100, 1999, 150050]) {
      expect(parseNairaToKobo(koboToNairaInput(kobo))).toBe(kobo);
    }
  });
});
