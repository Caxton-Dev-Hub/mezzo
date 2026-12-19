'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft, Keyboard } from 'lucide-react';
import { LazyQRScanner } from '@/components/lazy';
import { PowerbankScannerPanel } from '@/components/powerbank-scanner-panel';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { toast } from '@/components/ui/toast';
import { AuthGuard } from '@/components/auth-guard';
import { parseScanCode, type ScanCode } from '@/lib/scan-code';

export default function StaffScanPage() {
  const [code, setCode] = useState<ScanCode | null>(null);
  const [manual, setManual] = useState('');

  const accept = (raw: string) => {
    const parsed = parseScanCode(raw);
    if (!parsed) {
      toast.error('That is not a Mezzo Charge powerbank code.');
      return;
    }
    setCode(parsed);
  };

  const handleManual = (event: FormEvent) => {
    event.preventDefault();
    accept(manual);
  };

  return (
    <AuthGuard require="staff">
      <ButtonLink href="/staff" variant="ghost" size="sm" className="-ml-3 mb-4">
        <ArrowLeft className="h-4 w-4" />
        Staff
      </ButtonLink>
      <PageHeader
        eyebrow="Staff"
        title="Powerbank scanner"
        description="Look up any powerbank in your shops and update its status."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardBody className="space-y-4">
            <LazyQRScanner onScan={accept} />
            <form onSubmit={handleManual} className="flex gap-2">
              <div className="relative flex-1">
                <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
                <Input
                  value={manual}
                  onChange={(event) => setManual(event.target.value)}
                  placeholder="Number, ID or scan link"
                  aria-label="Powerbank number, ID or scan link"
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="secondary" disabled={!manual.trim()}>
                Look up
              </Button>
            </form>
          </CardBody>
        </Card>
        <PowerbankScannerPanel key={code ? JSON.stringify(code) : 'none'} code={code} />
      </div>
    </AuthGuard>
  );
}
