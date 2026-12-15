export type ScanCode =
  | { kind: 'id'; id: string }
  | { kind: 'number'; number: string; shopId: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMBER = /^\d{1,3}$/;

export function parseScanParams(params: URLSearchParams): ScanCode | null {
  const id = params.get('powerbank')?.trim();
  if (id && UUID.test(id)) {
    return { kind: 'id', id: id.toLowerCase() };
  }
  const number = params.get('pb')?.trim();
  if (number && NUMBER.test(number)) {
    const shopId = params.get('shop')?.trim();
    return { kind: 'number', number, shopId: shopId && UUID.test(shopId) ? shopId : null };
  }
  return null;
}

export function parseScanCode(raw: string): ScanCode | null {
  const value = raw.trim();
  if (!value) {
    return null;
  }
  if (UUID.test(value)) {
    return { kind: 'id', id: value.toLowerCase() };
  }
  if (NUMBER.test(value)) {
    return { kind: 'number', number: value, shopId: null };
  }
  const queryStart = value.indexOf('?');
  if (queryStart === -1) {
    return null;
  }
  return parseScanParams(new URLSearchParams(value.slice(queryStart + 1)));
}

export function scanPath(code: ScanCode): string {
  if (code.kind === 'id') {
    return `/scan?powerbank=${code.id}`;
  }
  const shop = code.shopId ? `&shop=${code.shopId}` : '';
  return `/scan?pb=${code.number}${shop}`;
}
