'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CameraOff, Loader2 } from 'lucide-react';
import type { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
  onScan: (result: string) => void;
}

type ScannerState = 'starting' | 'scanning' | 'denied' | 'unsupported' | 'failed';

const DUPLICATE_WINDOW_MS = 2500;

function describeFailure(error: unknown): ScannerState {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /NotAllowed|Permission|denied/i.test(message) ? 'denied' : 'failed';
}

export function QRScanner({ onScan }: QRScannerProps) {
  const elementId = `qr-reader-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const onScanRef = useRef(onScan);
  const lastScanRef = useRef<{ text: string; at: number } | null>(null);
  const [state, setState] = useState<ScannerState>('starting');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('unsupported');
      return undefined;
    }

    let cancelled = false;
    let scanner: Html5Qrcode | null = null;
    let started: Promise<void> | null = null;

    const handleDecoded = (text: string) => {
      const last = lastScanRef.current;
      const now = Date.now();
      if (last && last.text === text && now - last.at < DUPLICATE_WINDOW_MS) {
        return;
      }
      lastScanRef.current = { text, at: now };
      onScanRef.current(text);
    };

    void import('html5-qrcode')
      .then(({ Html5Qrcode: Scanner }) => {
        if (cancelled) {
          return;
        }
        scanner = new Scanner(elementId);
        started = scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          handleDecoded,
          () => undefined,
        );
        return started.then(() => {
          if (!cancelled) {
            setState('scanning');
          }
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState(describeFailure(error));
        }
      });

    return () => {
      cancelled = true;
      if (scanner && started) {
        const active = scanner;
        void started.then(() => active.stop()).catch(() => undefined);
      }
    };
  }, [elementId]);

  if (state === 'denied' || state === 'unsupported' || state === 'failed') {
    return (
      <div className="flex aspect-square flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface-2 p-8 text-center">
        <CameraOff className="mb-3 h-8 w-8 text-fog" />
        <p className="font-medium">
          {state === 'denied'
            ? 'Camera access was blocked'
            : state === 'unsupported'
              ? 'This browser cannot use the camera'
              : 'The camera could not start'}
        </p>
        <p className="mt-1 max-w-xs text-sm text-fog">
          {state === 'denied'
            ? 'Allow camera access in your browser settings, then reload the page.'
            : 'Enter the code printed on the powerbank instead.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative aspect-square overflow-hidden rounded-2xl bg-vellum">
      <div id={elementId} className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
      {state === 'starting' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink/80">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm">Starting camera…</p>
        </div>
      ) : (
        <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-vellum/80 to-transparent px-4 pb-4 pt-10 text-center text-sm text-ink">
          Point your camera at the code on the powerbank
        </p>
      )}
    </div>
  );
}
