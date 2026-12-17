export const SITE_NAME = 'Mezzo Charge';

export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  if (configured) {
    return configured;
  }
  return typeof window === 'undefined' ? 'https://charge.mezzoescrow.xyz' : window.location.origin;
}
