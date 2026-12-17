import type { ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      tone: {
        mint: 'border-mint/20 bg-mint/10 text-mint-deep',
        amber: 'border-seller/20 bg-seller/10 text-seller-deep',
        danger: 'border-danger/20 bg-danger/10 text-danger-deep',
        blue: 'border-buyer/20 bg-buyer/10 text-buyer-deep',
        neutral: 'border-line bg-ink-2 text-fog',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

const dotColors = {
  mint: 'bg-mint',
  amber: 'bg-seller',
  danger: 'bg-danger',
  blue: 'bg-buyer',
  neutral: 'bg-mute',
} as const;

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', dot = false, pulse = false, className, children }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 rounded-full', dotColors[tone], pulse && 'animate-pulse-dot')}
        />
      ) : null}
      {children}
    </span>
  );
}
