'use client';

import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { generateQRCode } from '@/lib/qrcode';

interface QRCodeDisplayProps {
  url: string;
  title?: string;
  subtitle?: string;
  downloadFileName?: string;
  showActions?: boolean;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function QRCodeDisplay({
  url,
  title,
  subtitle,
  downloadFileName = 'qrcode.png',
  showActions = true,
}: QRCodeDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDataUrl(null);
    setFailed(false);
    generateQRCode(url)
      .then((result) => {
        if (!cancelled) {
          setDataUrl(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const handleDownload = () => {
    if (!dataUrl) {
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = downloadFileName;
    link.click();
  };

  const handlePrint = () => {
    if (!dataUrl) {
      return;
    }
    const printWindow = window.open('', '_blank', 'width=420,height=560');
    if (!printWindow) {
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><title>${escapeHtml(title ?? 'QR code')}</title>
<style>body{margin:32px;text-align:center;font-family:system-ui,sans-serif;color:#16241c}img{width:280px;height:280px}p{color:#4f5d50;margin:6px 0}</style>
</head><body>${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
<img src="${dataUrl}" alt="QR code"/><p>Scan to rent with Mezzo Charge</p></body></html>`);
    printWindow.document.close();
    printWindow.onload = () => printWindow.print();
  };

  return (
    <div className="text-center">
      {title ? <p className="font-display text-2xl">{title}</p> : null}
      {subtitle ? <p className="mt-0.5 text-sm text-fog">{subtitle}</p> : null}
      <div className="mx-auto mt-4 flex aspect-square w-full max-w-[240px] items-center justify-center rounded-2xl border border-line bg-white p-3 shadow-card">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={dataUrl} alt={`QR code for ${url}`} className="h-full w-full animate-fade-in" />
        ) : failed ? (
          <p className="text-sm text-danger">Could not generate the code.</p>
        ) : (
          <Skeleton className="h-full w-full rounded-xl" />
        )}
      </div>
      <p className="mt-3 break-all font-mono text-[11px] text-mute">{url}</p>
      {showActions ? (
        <div className="mt-4 flex justify-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleDownload} disabled={!dataUrl}>
            <Download className="h-4 w-4" />
            Download
          </Button>
          <Button size="sm" variant="dark" onClick={handlePrint} disabled={!dataUrl}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      ) : null}
    </div>
  );
}
