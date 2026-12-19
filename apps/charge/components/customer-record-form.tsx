'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, RefreshCw } from 'lucide-react';
import {
  customerDetailsSchema,
  MAX_CUSTOMER_PHOTO_BYTES,
  type AvatarMimeType,
  type CustomerDetails,
  type CustomerIdentity,
} from '@mezzo/shared-types';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Field, Input, Textarea } from './ui/field';
import { toast } from './ui/toast';
import { queryKeys } from '@/hooks/queries';
import { saveCustomerRecord, uploadCustomerPhoto } from '@/lib/api-client';
import { cn, errorMessage } from '@/lib/utils';

const ACCEPTED_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

interface CustomerRecordFormProps {
  identity: CustomerIdentity;
  onSaved: () => void;
  onCancel?: () => void;
}

export function CustomerRecordForm({ identity, onSaved, onCancel }: CustomerRecordFormProps) {
  const queryClient = useQueryClient();
  const { record } = identity;
  const [photo, setPhoto] = useState<{ file: File; previewUrl: string } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerDetails>({
    resolver: zodResolver(customerDetailsSchema),
    defaultValues: {
      address: record?.address ?? '',
      fullName: (record ? record.fullName : identity.suggestedFullName) ?? '',
      alternativePhone: record?.alternativePhone ?? '',
      nextOfKinName: record?.nextOfKinName ?? '',
      nextOfKinPhone: record?.nextOfKinPhone ?? '',
      workplace: record?.workplace ?? '',
      landmark: record?.landmark ?? '',
      notes: record?.notes ?? '',
    },
  });

  useEffect(() => {
    return () => {
      if (photo) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
  }, [photo]);

  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setPhotoError('Use a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_CUSTOMER_PHOTO_BYTES) {
      setPhotoError('The photo must be smaller than 10 MB.');
      return;
    }
    setPhotoError(null);
    setPhoto({ file, previewUrl: URL.createObjectURL(file) });
  };

  const hasPhoto = photo !== null || record !== null;
  const checkPhoto = () => {
    if (!hasPhoto) {
      setPhotoError('Take a photo of the customer.');
    }
  };

  const save = async (details: CustomerDetails) => {
    if (!hasPhoto) {
      checkPhoto();
      return;
    }
    setError(null);
    try {
      const uploaded = photo
        ? await uploadCustomerPhoto(identity.userId, photo.file, photo.file.type as AvatarMimeType)
        : null;
      const saved = await saveCustomerRecord(identity.userId, { ...details, photo: uploaded });
      queryClient.setQueryData(queryKeys.customer(identity.userId), saved);
      toast.success('Customer details saved');
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not save the customer details. Please try again.'));
    }
  };

  const shownPhoto = photo?.previewUrl ?? record?.photoUrl ?? null;
  const optional = (label: string) => (
    <>
      {label} <span className="font-normal text-mute">(optional)</span>
    </>
  );

  return (
    <form
      onSubmit={(event) => {
        event.stopPropagation();
        void handleSubmit(save, checkPhoto)(event);
      }}
      className="space-y-5"
      noValidate
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div>
        <p className="mb-1.5 text-sm font-medium">Customer photo</p>
        <label
          htmlFor="customer-photo"
          className={cn(
            'relative flex h-56 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition-colors focus-within:border-mint',
            photoError ? 'border-danger/50 bg-danger/5' : 'border-line-strong bg-surface-2 hover:border-mint/50',
          )}
        >
          {shownPhoto ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shownPhoto} alt="Customer" className="h-full w-full object-contain p-2" />
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-surface/90 px-2.5 py-1 text-xs font-medium shadow-card">
                <RefreshCw className="h-3.5 w-3.5" />
                Retake
              </span>
            </>
          ) : (
            <>
              <Camera className="h-9 w-9 text-mute" />
              <span className="mt-3 text-sm font-medium">Take a photo of the customer</span>
              <span className="mt-1 text-xs text-mute">Face clearly visible · up to 10 MB</span>
            </>
          )}
          <input
            id="customer-photo"
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            capture="environment"
            onChange={handlePhoto}
            className="sr-only"
          />
        </label>
        {photoError ? (
          <p className="mt-1.5 text-sm text-danger" role="alert">
            {photoError}
          </p>
        ) : null}
      </div>

      <Field label="Home address" htmlFor="customer-address" error={errors.address?.message}>
        <Textarea
          id="customer-address"
          rows={2}
          maxLength={500}
          aria-invalid={Boolean(errors.address)}
          {...register('address')}
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={optional('Full name')} htmlFor="customer-name">
          <Input id="customer-name" maxLength={255} autoComplete="off" {...register('fullName')} />
        </Field>
        <Field label={optional('Alternative phone')} htmlFor="customer-phone">
          <Input id="customer-phone" type="tel" maxLength={32} autoComplete="off" {...register('alternativePhone')} />
        </Field>
        <Field label={optional('Next of kin name')} htmlFor="customer-kin-name">
          <Input id="customer-kin-name" maxLength={255} autoComplete="off" {...register('nextOfKinName')} />
        </Field>
        <Field label={optional('Next of kin phone')} htmlFor="customer-kin-phone">
          <Input id="customer-kin-phone" type="tel" maxLength={32} autoComplete="off" {...register('nextOfKinPhone')} />
        </Field>
        <Field label={optional('Workplace or school')} htmlFor="customer-workplace">
          <Input id="customer-workplace" maxLength={255} autoComplete="off" {...register('workplace')} />
        </Field>
        <Field label={optional('Nearest landmark')} htmlFor="customer-landmark">
          <Input id="customer-landmark" maxLength={255} autoComplete="off" {...register('landmark')} />
        </Field>
      </div>
      <Field label={optional('Staff notes')} htmlFor="customer-notes" hint="Only staff and admins can see these details.">
        <Textarea id="customer-notes" rows={2} maxLength={1000} {...register('notes')} />
      </Field>

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={isSubmitting}>
          Save customer details
        </Button>
      </div>
    </form>
  );
}
