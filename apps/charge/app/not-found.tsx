import { Compass } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFound() {
  return (
    <AppShell>
      <EmptyState
        className="py-24"
        icon={<Compass className="h-6 w-6" />}
        title="This page could not be found"
        description="The link may be broken, or the page may have moved."
        action={<ButtonLink href="/">Back to Mezzo Charge</ButtonLink>}
      />
    </AppShell>
  );
}
