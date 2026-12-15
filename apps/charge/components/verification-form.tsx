'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, ImagePlus, RefreshCw } from 'lucide-react';
import { Alert } from './ui/alert';
import { Button, ButtonLink } from './ui/button';
import { Card, CardBody } from './ui/card';
import { Field, Input } from './ui/field';
import { submitVerification, uploadFile } from '@/lib/api-client';
import { cn, errorMessage } from '@/lib/utils';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

const verificationSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your full name').max(255),
  phoneNumber: z.string().trim().min(7, 'Enter a valid phone number').max(32),
  photo: z
    .custom<File>((value) => typeof File !== 'undefined' && value instanceof File, 'Add a photo of your ID')
    .refine((file) => file.size <= MAX_FILE_SIZE, 'The photo must be smaller than 10 MB')
    .refine((file) => ACCEPTED_TYPES.includes(file.type), 'Use a JPEG, PNG or WebP image'),
});

type VerificationForm = z.infer<typeof verificationSchema>;

export function VerificationForm() {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<VerificationForm>({ resolver: zodResolver(verificationSchema) });

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
    setValue('photo', file, { shouldValidate: true });
  };

  const onSubmit = async (data: VerificationForm) => {
    setError(null);
    try {
      const photoStorageKey = await uploadFile(data.photo);
      await submitVerification({ fullName: data.fullName, phoneNumber: data.phoneNumber, photoStorageKey });
      setSubmitted(true);
    } catch (err) {
      setError(errorMessage(err, 'We could not submit your verification. Please try again.'));
    }
  };

  if (submitted) {
    return (
      <Card className="animate-scale-in">
        <CardBody className="flex flex-col items-center py-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-mint/10 text-mint">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-5 font-display text-3xl">Submitted for review</h2>
          <p className="mt-2 max-w-sm text-fog">
            Our team usually reviews new verifications within a few hours. You can start renting as soon as it is
            approved.
          </p>
          <ButtonLink href="/dashboard" className="mt-6">
            Back to dashboard
          </ButtonLink>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardBody>
        <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-6" noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message} hint="As shown on your ID">
              <Input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} {...register('fullName')} />
            </Field>
            <Field label="Phone number" htmlFor="phoneNumber" error={errors.phoneNumber?.message}>
              <Input
                id="phoneNumber"
                type="tel"
                autoComplete="tel"
                placeholder="+234 800 000 0000"
                aria-invalid={Boolean(errors.phoneNumber)}
                {...register('phoneNumber')}
              />
            </Field>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium">Photo of your ID</p>
            <label
              htmlFor="photo"
              className={cn(
                'group relative flex h-64 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition-colors',
                errors.photo ? 'border-danger/50 bg-danger/5' : 'border-line-strong bg-surface-2 hover:border-mint/50 hover:bg-mint/5',
              )}
            >
              {previewUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt="Selected ID" className="h-full w-full animate-fade-in object-contain p-3" />
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-surface/90 px-2.5 py-1 text-xs font-medium shadow-card">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Replace
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-10 w-10 text-mute transition-colors group-hover:text-mint" />
                  <p className="mt-3 text-sm font-medium">Upload a clear photo of your ID</p>
                  <p className="mt-1 text-xs text-mute">National ID, driver&apos;s licence or passport · up to 10 MB</p>
                </>
              )}
              <input
                id="photo"
                type="file"
                accept={ACCEPTED_TYPES.join(',')}
                capture="environment"
                onChange={handlePhoto}
                className="sr-only"
              />
            </label>
            {errors.photo ? (
              <p className="mt-1.5 text-sm text-danger" role="alert">
                {errors.photo.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Submit for review
          </Button>
          <p className="text-center text-xs text-mute">
            Your ID is only visible to Mezzo admins and the staff who serve you.
          </p>
        </form>
      </CardBody>
    </Card>
  );
}
