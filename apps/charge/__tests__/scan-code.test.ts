import { describe, expect, it } from 'vitest';
import { parseScanCode, parseScanParams, scanPath } from '../lib/scan-code';

const ID = '3f2b8c1e-9a4d-4e7f-8b21-0c5d6e7f8a9b';
const SHOP = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

describe('parseScanCode', () => {
  it('accepts a bare powerbank id', () => {
    expect(parseScanCode(` ${ID.toUpperCase()} `)).toEqual({ kind: 'id', id: ID });
  });

  it('accepts a bare number', () => {
    expect(parseScanCode('7')).toEqual({ kind: 'number', number: '7', shopId: null });
  });

  it('reads id links produced by new QR codes', () => {
    expect(parseScanCode(`https://charge.example.com/scan?powerbank=${ID}`)).toEqual({ kind: 'id', id: ID });
  });

  it('reads legacy number links with an optional shop', () => {
    expect(parseScanCode(`https://charge.example.com/scan?pb=12&shop=${SHOP}`)).toEqual({
      kind: 'number',
      number: '12',
      shopId: SHOP,
    });
    expect(parseScanCode('/scan?pb=12&shop=nope')).toEqual({ kind: 'number', number: '12', shopId: null });
  });

  it('rejects anything else', () => {
    expect(parseScanCode('')).toBeNull();
    expect(parseScanCode('hello')).toBeNull();
    expect(parseScanCode('https://example.com/scan')).toBeNull();
    expect(parseScanCode('https://example.com/scan?powerbank=not-a-uuid')).toBeNull();
  });
});

describe('scanPath', () => {
  it('round-trips through parseScanParams', () => {
    const codes = [
      { kind: 'id' as const, id: ID },
      { kind: 'number' as const, number: '4', shopId: SHOP },
      { kind: 'number' as const, number: '4', shopId: null },
    ];
    for (const code of codes) {
      const path = scanPath(code);
      expect(parseScanParams(new URLSearchParams(path.split('?')[1]))).toEqual(code);
    }
  });
});
