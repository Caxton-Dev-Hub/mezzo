import type { ReactNode } from 'react';

interface AuthCardProps {
  title: string;
  description: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  return (
    <>
      <div className="rounded-2xl border border-line bg-surface p-8 shadow-float">
        <div className="mb-7 text-center">
          <h1 className="font-display text-3xl">{title}</h1>
          <p className="mt-1.5 text-sm text-fog">{description}</p>
        </div>
        {children}
      </div>
      {footer ? <div className="mt-6 text-center text-sm text-fog">{footer}</div> : null}
    </>
  );
}
