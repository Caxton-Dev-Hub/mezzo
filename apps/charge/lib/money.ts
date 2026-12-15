const SYMBOLS: Record<string, string> = { NGN: '₦' };

function toMinorUnits(amount: string | number): number {
  const value = typeof amount === 'number' ? amount : Number(amount);
  return Number.isFinite(value) ? Math.trunc(value) : 0;
}

export function formatKobo(amount: string | number, currency = 'NGN'): string {
  const minor = toMinorUnits(amount);
  const sign = minor < 0 ? '-' : '';
  const absolute = Math.abs(minor);
  const whole = Math.floor(absolute / 100).toLocaleString('en-NG');
  const fraction = String(absolute % 100).padStart(2, '0');
  const symbol = SYMBOLS[currency] ?? `${currency} `;
  return `${sign}${symbol}${whole}.${fraction}`;
}

export function formatKoboCompact(amount: string | number, currency = 'NGN'): string {
  const minor = toMinorUnits(amount);
  const symbol = SYMBOLS[currency] ?? `${currency} `;
  if (minor % 100 === 0) {
    return `${minor < 0 ? '-' : ''}${symbol}${Math.abs(minor / 100).toLocaleString('en-NG')}`;
  }
  return formatKobo(minor, currency);
}

export function parseNairaToKobo(input: string): number | null {
  const trimmed = input.trim().replace(/,/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  const kobo = whole * 100 + fraction;
  return Number.isSafeInteger(kobo) ? kobo : null;
}

export function koboToNairaInput(kobo: number): string {
  const whole = Math.floor(kobo / 100);
  const fraction = kobo % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, '0')}`;
}
