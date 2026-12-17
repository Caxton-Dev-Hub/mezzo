'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquareText, ShieldCheck } from 'lucide-react';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Alert } from './ui/alert';
import { Field, Input } from './ui/field';
import { resendPhoneVerification, verifyPhone } from '@/lib/api-client';
import { errorMessage } from '@/lib/utils';

const RESEND_COOLDOWN_MS = 30_000;

function cooldownKey(phone: string): string {
  return `phone-verify-resend-${phone.trim().toLowerCase()}`;
}

function remainingCooldown(phone: string): number {
  const stored = Number(localStorage.getItem(cooldownKey(phone)) ?? 0);
  return Math.max(0, Math.ceil((stored - Date.now()) / 1000));
}

interface PhoneVerificationModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: () => void;
}

export function PhoneVerificationModal({ open, onClose, onVerified }: PhoneVerificationModalProps) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!phone.trim()) {
      setCooldown(0);
      return undefined;
    }
    setCooldown(remainingCooldown(phone));
    const timer = setInterval(() => setCooldown(remainingCooldown(phone)), 1000);
    return () => clearInterval(timer);
  }, [phone]);

  const sendCode = async () => {
    if (!phone.trim()) {
      setError('Enter your phone number.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      await resendPhoneVerification({ phone: phone.trim() });
      localStorage.setItem(cooldownKey(phone), String(Date.now() + RESEND_COOLDOWN_MS));
      setCooldown(RESEND_COOLDOWN_MS / 1000);
      setCodeSent(true);
    } catch (err) {
      setError(errorMessage(err, 'Could not send the code. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (event: FormEvent) => {
    event.preventDefault();
    if (code.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setError(null);
    setVerifying(true);
    try {
      await verifyPhone({ phone: phone.trim(), code });
      onVerified();
    } catch (err) {
      setError(errorMessage(err, 'Verification failed. Please try again.'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!verifying}
      title="Verify your phone"
      description="We text you if a rental runs overdue. You only do this once."
      icon={<ShieldCheck className="h-5 w-5" />}
    >
      <form onSubmit={(event) => void handleVerify(event)} className="space-y-4">
        <Field label="Phone number" htmlFor="verify-phone">
          <div className="flex gap-2">
            <Input
              id="verify-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                if (codeSent) {
                  setCode('');
                  setCodeSent(false);
                }
              }}
              placeholder="+234 800 000 0000"
              disabled={sending || verifying}
              autoFocus
            />
            <Button
              variant="secondary"
              onClick={() => void sendCode()}
              loading={sending}
              disabled={verifying || cooldown > 0 || !phone.trim()}
              className="shrink-0"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : codeSent ? 'Resend' : 'Send code'}
            </Button>
          </div>
        </Field>

        {codeSent ? (
          <div className="animate-rise-in space-y-4">
            <Alert tone="success">
              <span className="flex items-center gap-1.5">
                <MessageSquareText className="h-4 w-4" />
                Code sent. Check your messages.
              </span>
            </Alert>
            <Field label="Verification code" htmlFor="verify-code">
              <Input
                id="verify-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => {
                  if (/^\d{0,6}$/.test(event.target.value)) {
                    setCode(event.target.value);
                    setError(null);
                  }
                }}
                placeholder="000000"
                disabled={verifying}
                className="text-center font-mono text-2xl tracking-[0.5em]"
              />
            </Field>
          </div>
        ) : null}

        {error ? <Alert tone="danger">{error}</Alert> : null}

        <Button type="submit" className="w-full" size="lg" loading={verifying} disabled={!codeSent || code.length !== 6}>
          Verify phone
        </Button>
      </form>
    </Modal>
  );
}
