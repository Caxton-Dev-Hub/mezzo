import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

const controlClass =
  'w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-vellum shadow-hairline transition-colors placeholder:text-mute focus:border-mint focus:outline-none focus:ring-4 focus:ring-mint/10 disabled:cursor-not-allowed disabled:bg-ink-2 disabled:text-mute aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/10';

interface FieldProps {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-vellum">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-mute">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(controlClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(controlClass, 'appearance-auto pr-8', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(controlClass, 'resize-none', className)} {...props} />;
}
