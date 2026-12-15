'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function RouteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-6 py-24">
      <EmptyState
        icon={<TriangleAlert className="h-6 w-6" />}
        title="Something went wrong"
        description="An unexpected error interrupted this page. Try again, or head back to your dashboard."
        action={
          <div className="flex gap-2">
            <Button onClick={reset}>
              <RotateCcw className="h-4 w-4" />
              Try again
            </Button>
            <ButtonLink href="/dashboard" variant="secondary">
              Dashboard
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}
