'use client';

import { LazyQRCodeDisplay } from './lazy';
import { siteUrl } from '@/lib/site';

export function HomeQRCode() {
  return <LazyQRCodeDisplay url={siteUrl()} showActions={false} />;
}
