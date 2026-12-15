import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const tones = {
  info: { box: 'border-buyer/20 bg-buyer/5 text-buyer-deep', icon: Info },
  success: { box: 'border-mint/20 bg-mint/5 text-mint-deep', icon: CheckCircle2 },
  warning: { box: 'border-seller/25 bg-seller/5 text-seller-deep', icon: AlertTriangle },
  danger: { box: 'border-danger/20 bg-danger/5 text-danger-deep', icon: XCircle },
} as const;

interface AlertProps {
  tone?: keyof typeof tones;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Alert({ tone = 'info', title, children, action, className }: AlertProps) {
  const { box, icon: Icon } = tones[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex animate-fade-in gap-3 rounded-xl border p-4 text-sm', box, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className={cn('text-current/90', title ? 'mt-1' : null)}>{children}</div> : null}
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}
