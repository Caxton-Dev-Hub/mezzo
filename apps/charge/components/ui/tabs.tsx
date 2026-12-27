'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
  href?: string;
}

interface TabsProps<T extends string> {
  items: Array<TabItem<T>>;
  value: T;
  onChange?: (value: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, className }: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && active) {
      const offset = active.getBoundingClientRect().left - list.getBoundingClientRect().left;
      list.scrollLeft += offset - (list.clientWidth - active.clientWidth) / 2;
    }
  }, [value]);

  return (
    <div
      ref={listRef}
      role="tablist"
      className={cn(
        'inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-ink-2/70 p-1',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        const classes = cn(
          'inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all',
          active ? 'bg-surface text-vellum shadow-card' : 'text-fog hover:text-vellum',
        );
        const content = (
          <>
            {item.label}
            {item.count !== undefined ? (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11px] tabular',
                  active ? 'bg-mint/10 text-mint-deep' : 'bg-line-soft text-fog',
                )}
              >
                {item.count}
              </span>
            ) : null}
          </>
        );
        return item.href ? (
          <Link key={item.value} href={item.href} role="tab" aria-selected={active} className={classes}>
            {content}
          </Link>
        ) : (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(item.value)}
            className={classes}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
