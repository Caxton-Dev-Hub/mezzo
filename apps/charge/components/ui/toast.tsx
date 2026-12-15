'use client';

import { create } from 'zustand';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastTone = 'success' | 'error';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastState {
  items: ToastItem[];
  push: (tone: ToastTone, message: string) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

const useToastStore = create<ToastState>()((set, get) => ({
  items: [],
  push: (tone, message) => {
    const id = nextId++;
    set({ items: [...get().items.slice(-3), { id, tone, message }] });
    setTimeout(() => get().dismiss(id), tone === 'error' ? 6000 : 4000);
  },
  dismiss: (id) => set({ items: get().items.filter((item) => item.id !== id) }),
}));

export const toast = {
  success: (message: string) => useToastStore.getState().push('success', message),
  error: (message: string) => useToastStore.getState().push('error', message),
};

export function Toaster() {
  const items = useToastStore((state) => state.items);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:bottom-auto sm:left-auto sm:right-4 sm:top-20 sm:items-end"
    >
      {items.map((item) => {
        const Icon = item.tone === 'success' ? CheckCircle2 : XCircle;
        return (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-scale-in items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm shadow-float"
          >
            <Icon
              className={cn('mt-0.5 h-4 w-4 shrink-0', item.tone === 'success' ? 'text-mint' : 'text-danger')}
              aria-hidden="true"
            />
            <p className="flex-1 text-vellum">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="-mr-1 rounded p-0.5 text-mute hover:text-vellum"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
