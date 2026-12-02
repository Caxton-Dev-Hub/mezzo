'use client';

import { useState, useEffect, FormEvent } from 'react';
import { X, Loader2, Phone, Shield } from 'lucide-react';
import { resendPhoneVerification, verifyPhone } from '@/lib/api-client';
import { ApiError } from '@/lib/api-client';

interface PhoneVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  userPhone?: string;
}

const RESEND_COOLDOWN_MS = 30000; // 30 seconds

function normalizePhone(phone: string): string {
  return phone.trim().toLowerCase();
}

function getStorageKey(phone: string): string {
  return `phone-verify-resend-${normalizePhone(phone)}`;
}

function getResendCooldownEnd(phone: string): number | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(getStorageKey(phone));
  return stored ? parseInt(stored, 10) : null;
}

function setResendCooldownEnd(phone: string): void {
  if (typeof window === 'undefined') return;
  const cooldownEnd = Date.now() + RESEND_COOLDOWN_MS;
  localStorage.setItem(getStorageKey(phone), cooldownEnd.toString());
}

export function PhoneVerificationModal({
  isOpen,
  onClose,
  onSuccess,
  userPhone,
}: PhoneVerificationModalProps) {
  const [phone, setPhone] = useState(userPhone || '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Update phone if userPhone prop changes
  useEffect(() => {
    if (userPhone) {
      setPhone(userPhone);
    }
  }, [userPhone]);

  // Cooldown timer
  useEffect(() => {
    if (!phone) return;

    const checkCooldown = () => {
      const cooldownEnd = getResendCooldownEnd(phone);
      if (cooldownEnd) {
        const remaining = Math.max(0, Math.ceil((cooldownEnd - Date.now()) / 1000));
        setCooldownSeconds(remaining);
      } else {
        setCooldownSeconds(0);
      }
    };

    checkCooldown();
    const interval = setInterval(checkCooldown, 1000);
    return () => clearInterval(interval);
  }, [phone]);

  // ESC key to close
  useEffect(() => {
    if (!isOpen) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleSendCode = async () => {
    if (!phone.trim()) {
      setError('Please enter your phone number');
      return;
    }

    setError('');
    setIsSending(true);

    try {
      await resendPhoneVerification({ phone: phone.trim() });
      setCodeSent(true);
      setResendCooldownEnd(normalizePhone(phone));
      setCooldownSeconds(30);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to send verification code. Please try again.');
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();

    if (!phone.trim()) {
      setError('Please enter your phone number');
      return;
    }

    if (!code.trim() || code.length !== 6) {
      setError('Please enter the 6-digit verification code');
      return;
    }

    setError('');
    setIsVerifying(true);

    try {
      await verifyPhone({ phone: phone.trim(), code: code.trim() });
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Verification failed. Please try again.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCodeChange = (value: string) => {
    // Only allow digits, max 6 characters
    if (/^\d{0,6}$/.test(value)) {
      setCode(value);
      setError('');
    }
  };

  const handlePhoneChange = (value: string) => {
    setPhone(value);
    // Clear code and codeSent state when phone changes
    // to prevent submitting stale OTP to wrong number
    if (codeSent) {
      setCode('');
      setCodeSent(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-surface rounded-2xl shadow-float max-w-md w-full mx-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-line">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-mint/20 rounded-full flex items-center justify-center">
              <Shield className="w-5 h-5 text-mint" />
            </div>
            <h2 className="text-2xl font-display">Verify Phone Number</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-ink rounded-lg transition-colors"
            aria-label="Close"
            disabled={isVerifying}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleVerify} className="p-6">
          <p className="text-fog text-sm mb-6">
            We need to verify your phone number to ensure we can contact you if your rental is overdue.
          </p>

          {/* Phone Input */}
          <div className="mb-4">
            <label htmlFor="phone" className="block text-sm font-medium mb-2">
              Phone Number
            </label>
            <div className="flex gap-2">
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="+234 000 000 0000"
                className="flex-1 px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                disabled={isSending || isVerifying}
                autoFocus
              />
              <button
                type="button"
                onClick={handleSendCode}
                disabled={isSending || isVerifying || cooldownSeconds > 0 || !phone.trim()}
                className="px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex items-center gap-2"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : cooldownSeconds > 0 ? (
                  `Resend in ${cooldownSeconds}s`
                ) : codeSent ? (
                  'Resend Code'
                ) : (
                  'Send Code'
                )}
              </button>
            </div>
          </div>

          {/* OTP Input */}
          {codeSent && (
            <div className="mb-4">
              <label htmlFor="code" className="block text-sm font-medium mb-2">
                Verification Code
              </label>
              <input
                id="code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="000000"
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent text-center text-2xl font-mono tracking-widest"
                disabled={isVerifying}
                autoComplete="one-time-code"
              />
              <p className="text-xs text-fog mt-2">
                Enter the 6-digit code sent to your phone
              </p>
            </div>
          )}

          {/* Error Display */}
          {error && (
            <div className="mb-4 p-3 bg-danger/10 border border-danger/20 rounded-lg text-sm text-danger">
              {error}
            </div>
          )}

          {/* Success Message */}
          {codeSent && !error && (
            <div className="mb-4 p-3 bg-mint/10 border border-mint/20 rounded-lg text-sm text-mint flex items-center gap-2">
              <Phone className="w-4 h-4" />
              <span>Verification code sent! Check your messages.</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border border-line rounded-lg hover:bg-ink transition-colors font-medium"
              disabled={isVerifying}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!codeSent || !code || code.length !== 6 || isVerifying}
              className="flex-1 px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed shadow-mint flex items-center justify-center gap-2"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4" />
                  Verify
                </>
              )}
            </button>
          </div>
        </form>

        {/* Footer Info */}
        <div className="px-6 py-4 bg-ink/50 border-t border-line">
          <p className="text-xs text-fog">
            Your phone number will be used only to contact you about overdue rentals. We never share your information with third parties.
          </p>
        </div>
      </div>
    </div>
  );
}
