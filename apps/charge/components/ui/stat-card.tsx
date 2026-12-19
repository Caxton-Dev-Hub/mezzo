import type { ReactNode } from 'react';
import { Skeleton } from './skeleton';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  hint?: ReactNode;
  loading?: boolean;
  className?: string;
}

export function StatCard({ label, value, icon, hint, loading = false, className }: StatCardProps) {
  return (
    <div className={cn('rounded-2xl border border-line bg-surface p-5 shadow-card', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-fog">{label}</p>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-mint/10 text-mint">{icon}</div>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-28" />
      ) : (
        <p className="mt-2 animate-fade-in font-display text-3xl tabular lg:text-2xl xl:text-3xl">{value}</p>
      )}
      {hint ? <p className="mt-1 text-xs text-mute">{hint}</p> : null}
    </div>
  );
}
