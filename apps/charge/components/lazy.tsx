'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from './ui/skeleton';

export const LazyQRScanner = dynamic(() => import('./qr-scanner').then((mod) => mod.QRScanner), {
  ssr: false,
  loading: () => <Skeleton className="aspect-square w-full rounded-2xl" />,
});

export const LazyQRCodeDisplay = dynamic(
  () => import('./qrcode-display').then((mod) => mod.QRCodeDisplay),
  {
    ssr: false,
    loading: () => <Skeleton className="mx-auto aspect-square w-full max-w-[240px] rounded-2xl" />,
  },
);

export const LazyPowerbankQRModal = dynamic(
  () => import('./qrcode-modal').then((mod) => mod.PowerbankQRModal),
  { ssr: false },
);

export const LazyAddFundsModal = dynamic(
  () => import('./add-funds-modal').then((mod) => mod.AddFundsModal),
  { ssr: false },
);

export const LazyPhoneVerificationModal = dynamic(
  () => import('./phone-verification-modal').then((mod) => mod.PhoneVerificationModal),
  { ssr: false },
);
