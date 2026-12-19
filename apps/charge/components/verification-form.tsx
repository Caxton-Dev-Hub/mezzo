'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { submitVerificationSchema } from '@mezzo/shared-types';
import { BadgeCheck, Hourglass, ImagePlus, RefreshCw } from 'lucide-react';
import { Alert } from './ui/alert';
import { Button, ButtonLink } from './ui/button';
import { Card, CardBody } from './ui/card';
import { Field, Input } from './ui/field';
import { Skeleton } from './ui/skeleton';
import {
  getMyVerification,
  submitVerification,
  uploadVerificationPhoto,
  type VerificationResponse,
} from '@/lib/api-client';
import { cn, errorMessage, formatDateTime } from '@/lib/utils';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type AcceptedType = (typeof ACCEPTED_TYPES)[number];

function isAcceptedType(type: string): type is AcceptedType {
  return (ACCEPTED_TYPES as readonly string[]).includes(type);
}

const MY_VERIFICATION_KEY = ['verifications', 'me'] as const;

const verificationSchema = submitVerificationSchema.pick({ fullName: true, phoneNumber: true }).extend({
  photo: z
    .custom<File>((value) => typeof File !== 'undefined' && value instanceof File, 'Add a photo of your ID')
    .refine((file) => file.size <= MAX_FILE_SIZE, 'The photo must be smaller than 10 MB')
    .refine((file) => isAcceptedType(file.type), 'Use a JPEG, PNG or WebP image'),
});

type VerificationForm = z.infer<typeof verificationSchema>;

function StatusCard({ verification }: { verification: VerificationResponse }) {
  const approved = verification.status === 'APPROVED';
  return (
    <Card className="animate-scale-in">
      <CardBody className="flex flex-col items-center py-12 text-center">
        <div
          className={cn(
            'flex h-16 w-16 items-center justify-center rounded-full',
            approved ? 'bg-mint/10 text-mint' : 'bg-seller/10 text-seller',
          )}
        >
          {approved ? <BadgeCheck className="h-8 w-8" /> : <Hourglass className="h-8 w-8" />}
        </div>
        <h2 className="mt-5 font-display text-3xl">{approved ? 'You are verified' : 'Under review'}</h2>
        <p className="mt-2 max-w-sm text-fog">
          {approved
            ? 'Your identity is confirmed. You can rent powerbanks at any Mezzo Charge station.'
            : `We received your ID on ${formatDateTime(verification.submittedAt)}. You can start renting as soon as it is approved.`}
        </p>
        <ButtonLink href={approved ? '/browse' : '/dashboard'} className="mt-6">
          {approved ? 'Rent a powerbank' : 'Back to dashboard'}
        </ButtonLink>
      </CardBody>
    </Card>
  );
}

export function VerificationForm() {
  const query = useQuery({ queryKey: MY_VERIFICATION_KEY, queryFn: getMyVerification });

  if (query.isLoading) {
    return <Skeleton className="h-[34rem] w-full rounded-2xl" />;
  }

  const verification = query.data?.verification ?? null;
  if (verification && verification.status !== 'REJECTED') {
    return <StatusCard verification={verification} />;
  }

  return (
    <div className="space-y-4">
      {verification ? (
        <Alert tone="danger" title="Your last submission was not approved">
          {verification.reviewNotes ?? 'Please submit a clearer photo of a valid ID.'}
        </Alert>
      ) : null}
      <VerificationFields />
    </div>
  );
}

function VerificationFields() {
  const queryClient = useQueryClient();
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
      if (!isAcceptedType(data.photo.type)) {
        return;
      }
      const photoStorageKey = await uploadVerificationPhoto(data.photo, data.photo.type);
      await submitVerification({ fullName: data.fullName, phoneNumber: data.phoneNumber, photoStorageKey });
      await queryClient.invalidateQueries({ queryKey: MY_VERIFICATION_KEY });
    } catch (err) {
      setError(errorMessage(err, 'We could not submit your verification. Please try again.'));
    }
  };

  return (
    <Card>
      <CardBody>
        <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-6" noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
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
