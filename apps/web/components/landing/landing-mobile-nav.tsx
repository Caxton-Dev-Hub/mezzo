'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { buttonVariants } from '../ui/button';

interface LandingMobileNavProps {
  navLinks: Array<{ href: string; label: string }>;
  signedIn: boolean;
}

export function LandingMobileNav({ navLinks, signedIn }: LandingMobileNavProps) {
  const [open, setOpen] = useState(false);

  const handleClose = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="rounded-full p-2 text-fog hover:text-vellum md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-50 bg-ink/80 backdrop-blur-sm md:hidden"
            onClick={handleClose}
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[280px] transform border-l border-line-soft bg-surface shadow-float transition-transform duration-300 md:hidden">
            <div className="flex h-16 items-center justify-between border-b border-line-soft px-5">
              <span className="text-sm text-vellum">Menu</span>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close menu"
                className="rounded-full p-2 text-mute hover:text-vellum"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-col gap-1 p-4">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={handleClose}
                  className="rounded-lg px-4 py-3 text-fog transition-colors hover:bg-surface-2 hover:text-vellum"
                >
                  {link.label}
                </a>
              ))}
              <div className="my-2 border-t border-line-soft" />
              {signedIn ? (
                <Link
                  href="/dashboard"
                  onClick={handleClose}
                  className={buttonVariants({ size: 'sm', className: 'w-full' })}
                >
                  Go to dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={handleClose}
                    className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'w-full' })}
                  >
                    Log in
                  </Link>
                  <a
                    href="#waitlist"
                    onClick={handleClose}
                    className={buttonVariants({ size: 'sm', className: 'w-full' })}
                  >
                    Join the waitlist
                  </a>
                </>
              )}
            </nav>
          </div>
        </>
      )}
    </>
  );
}
