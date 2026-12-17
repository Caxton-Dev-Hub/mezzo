import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-8 shadow-card" role="status" aria-label="Loading">
      <Skeleton className="mx-auto h-7 w-48" />
      <Skeleton className="mx-auto mt-3 h-4 w-56" />
      <div className="mt-8 space-y-5">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    </div>
  );
}
