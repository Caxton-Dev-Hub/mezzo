import { Clock, Phone, ShieldCheck } from 'lucide-react';
import { VerificationForm } from '@/components/verification-form';
import { PageHeader } from '@/components/ui/page-header';

export default function VerifyPage() {
  return (
    <div className="mx-auto grid grid-cols-1 max-w-5xl gap-8 lg:grid-cols-[1fr_18rem]">
      <div>
        <PageHeader
          eyebrow="One-time setup"
          title="Verify your identity"
          description="We confirm who you are once, so partner shops can hand over powerbanks with confidence."
        />
        <VerificationForm />
      </div>
      <aside className="space-y-4 lg:pt-28">
        {[
          { icon: ShieldCheck, title: 'Private by default', body: 'Only admins and shop staff can view your ID.' },
          { icon: Clock, title: 'Quick review', body: 'Most verifications are approved within a few hours.' },
          { icon: Phone, title: 'Phone check', body: 'At your first rental we also text you a one-time code.' },
        ].map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-3 rounded-2xl border border-line bg-surface p-4 shadow-hairline">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
            <div>
              <p className="text-sm font-medium">{title}</p>
              <p className="text-sm text-fog">{body}</p>
            </div>
          </div>
        ))}
      </aside>
    </div>
  );
}
