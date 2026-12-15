import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2.5 transition-opacity hover:opacity-80">
        <Image src="/mezzo-mark.svg" alt="" width={32} height={32} priority />
        <span className="font-display text-2xl leading-none">
          Mezzo <span className="italic text-mint">Charge</span>
        </span>
      </Link>
      <div className="w-full max-w-md animate-rise-in">{children}</div>
    </div>
  );
}
