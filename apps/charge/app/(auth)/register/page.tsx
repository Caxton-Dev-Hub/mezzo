'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { registerSchema } from '@mezzo/shared-types';
import { AuthCard } from '@/components/auth-card';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { register as registerUser } from '@/lib/api-client';
import { safeRedirect } from '@/lib/redirect';
import { errorMessage } from '@/lib/utils';

const registerFormSchema = registerSchema
  .extend({ confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerFormSchema>;

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get('redirectTo'));
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { referralCode: searchParams.get('ref') ?? undefined },
  });

  const onSubmit = async (data: RegisterForm) => {
    setError(null);
    try {
      const response = await registerUser({
        email: data.email,
        password: data.password,
        referralCode: data.referralCode,
      });
      const params = new URLSearchParams({ email: response.email });
      if (redirectTo !== '/dashboard') {
        params.set('redirectTo', redirectTo);
      }
      router.push(`/verify-email?${params.toString()}`);
    } catch (err) {
      setError(errorMessage(err, 'Registration failed'));
    }
  };

  const loginHref = redirectTo === '/dashboard' ? '/login' : `/login?redirectTo=${encodeURIComponent(redirectTo)}`;

  return (
    <AuthCard
      title="Create your account"
      description="Start renting powerbanks in minutes."
      footer={
        <>
          Already have an account?{' '}
          <Link href={loginHref} className="font-medium text-mint hover:text-mint-deep">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-5" noValidate>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters">
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirmPassword)}
            {...register('confirmPassword')}
          />
        </Field>
        <Field
          label="Referral code"
          htmlFor="referralCode"
          error={errors.referralCode?.message}
          hint="Optional. From the person who invited you"
        >
          <Input
            id="referralCode"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={8}
            className="uppercase"
            aria-invalid={Boolean(errors.referralCode)}
            {...register('referralCode', {
              setValueAs: (value: string) => (value.trim() === '' ? undefined : value),
            })}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <div className="mt-5">
        <GoogleSignInButton redirectTo={redirectTo} referralCode={watch('referralCode')} />
      </div>
    </AuthCard>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterContent />
    </Suspense>
  );
}
