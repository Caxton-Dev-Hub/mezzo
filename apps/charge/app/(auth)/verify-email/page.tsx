'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { verifyEmailSchema, type VerifyEmailDto } from '@mezzo/shared-types';
import { AuthCard } from '@/components/auth-card';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { resendVerification, verifyEmail } from '@/lib/api-client';
import { safeRedirect } from '@/lib/redirect';
import { errorMessage } from '@/lib/utils';

const COOLDOWN_SECONDS = 30;

function cooldownKey(email: string) {
  return `resendCooldown:${email.toLowerCase()}`;
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get('email') ?? '';
  const redirectTo = safeRedirect(searchParams.get('redirectTo'));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<VerifyEmailDto>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { email: emailParam, code: '' },
  });

  useEffect(() => {
    if (!emailParam) {
      return;
    }
    const expiry = Number(localStorage.getItem(cooldownKey(emailParam)) ?? 0);
    setCooldown(Math.max(0, Math.ceil((expiry - Date.now()) / 1000)));
  }, [emailParam]);

  useEffect(() => {
    if (cooldown <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const onSubmit = async (data: VerifyEmailDto) => {
    setError(null);
    try {
      await verifyEmail(data);
      const params = new URLSearchParams({ verified: 'true', email: data.email });
      if (redirectTo !== '/dashboard') {
        params.set('redirectTo', redirectTo);
      }
      router.replace(`/login?${params.toString()}`);
    } catch (err) {
      setError(errorMessage(err, 'Verification failed'));
    }
  };

  const handleResend = async () => {
    const email = getValues('email');
    if (!email) {
      setError('Enter your email address first.');
      return;
    }
    setError(null);
    setResending(true);
    try {
      await resendVerification({ email });
      localStorage.setItem(cooldownKey(email), String(Date.now() + COOLDOWN_SECONDS * 1000));
      setCooldown(COOLDOWN_SECONDS);
      setNotice('A new code is on its way to your inbox.');
    } catch (err) {
      setError(errorMessage(err, 'Could not resend the code'));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthCard
      title="Check your email"
      description={
        emailParam ? (
          <>
            We sent a 6-digit code to <span className="font-medium text-vellum">{emailParam}</span>
          </>
        ) : (
          'Enter the 6-digit code we emailed you.'
        )
      }
      footer={
        <Link href="/login" className="hover:text-mint">
          Back to login
        </Link>
      }
    >
      <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-5" noValidate>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {notice && !error ? <Alert tone="success">{notice}</Alert> : null}
        {emailParam ? (
          <input type="hidden" {...register('email')} />
        ) : (
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" {...register('email')} />
          </Field>
        )}
        <Field label="Verification code" htmlFor="code" error={errors.code?.message}>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            autoFocus
            aria-invalid={Boolean(errors.code)}
            className="text-center font-mono text-2xl tracking-[0.5em]"
            {...register('code')}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Verify email
        </Button>
      </form>
      <div className="mt-5 text-center">
        <Button variant="ghost" size="sm" onClick={() => void handleResend()} loading={resending} disabled={cooldown > 0}>
          {cooldown > 0 ? `Resend code in ${cooldown}s` : "Didn't get it? Resend code"}
        </Button>
      </div>
    </AuthCard>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  );
}
