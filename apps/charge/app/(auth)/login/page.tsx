'use client';

import { Suspense, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginDto } from '@mezzo/shared-types';
import { AuthCard } from '@/components/auth-card';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ApiError, login } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth';
import { safeRedirect } from '@/lib/redirect';
import { errorMessage } from '@/lib/utils';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuth = useAuthStore((state) => state.setAuth);
  const redirectTo = safeRedirect(searchParams.get('redirectTo'));
  const justVerified = searchParams.get('verified') === 'true';
  const [error, setError] = useState<ReactNode>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginDto>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: searchParams.get('email') ?? '' },
  });

  const onSubmit = async (data: LoginDto) => {
    setError(null);
    try {
      const response = await login(data);
      setAuth(response.accessToken, response.refreshToken, {
        id: response.user.id,
        email: response.user.email,
        role: response.user.role,
        isVerified: response.user.emailVerified,
      });
      router.replace(redirectTo);
    } catch (err) {
      const message = errorMessage(err, 'Login failed');
      const unverified =
        (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') ||
        /verify.*email|email.*verif/i.test(message);
      setError(
        unverified ? (
          <>
            Your email is not verified yet.{' '}
            <Link
              href={`/verify-email?email=${encodeURIComponent(data.email)}`}
              className="font-medium underline underline-offset-2"
            >
              Verify it now
            </Link>
          </>
        ) : (
          message
        ),
      );
    }
  };

  const registerHref =
    redirectTo === '/dashboard' ? '/register' : `/register?redirectTo=${encodeURIComponent(redirectTo)}`;

  return (
    <AuthCard
      title="Welcome back"
      description="Log in to rent and manage your powerbanks."
      footer={
        <>
          New to Mezzo Charge?{' '}
          <Link href={registerHref} className="font-medium text-mint hover:text-mint-deep">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-5" noValidate>
        {justVerified ? <Alert tone="success">Email verified. You can log in now.</Alert> : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
          />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Log in
        </Button>
      </form>
      <div className="mt-5">
        <GoogleSignInButton redirectTo={redirectTo} />
      </div>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
