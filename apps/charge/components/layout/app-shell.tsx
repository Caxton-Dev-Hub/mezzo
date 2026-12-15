import type { ReactNode } from 'react';
import { Navbar } from './navbar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
      <footer className="border-t border-line/70 py-6 text-center text-xs text-mute">
        © {new Date().getFullYear()} Mezzo Charge · Part of the Mezzo ecosystem
      </footer>
    </div>
  );
}
