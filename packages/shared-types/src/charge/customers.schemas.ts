import { z } from 'zod';
import { nullableText } from '../common/nullable-text';
import { avatarMimeTypeSchema } from '../profiles/profile.schemas';

export const MAX_CUSTOMER_PHOTO_BYTES = 10 * 1024 * 1024;

export const customerDetailsSchema = z.object({
  address: z.string().trim().min(5, 'Enter the customer’s home address').max(500),
  fullName: nullableText(255),
  alternativePhone: nullableText(32),
  nextOfKinName: nullableText(255),
  nextOfKinPhone: nullableText(32),
  workplace: nullableText(255),
  landmark: nullableText(255),
  notes: nullableText(1000),
});

export type CustomerDetails = z.infer<typeof customerDetailsSchema>;

export const customerPhotoSchema = z.object({
  key: z.string().min(1),
  declaredMime: avatarMimeTypeSchema,
});

export const saveCustomerRecordSchema = customerDetailsSchema.extend({
  photo: customerPhotoSchema.nullable(),
});

export type SaveCustomerRecordDto = z.infer<typeof saveCustomerRecordSchema>;

export const presignCustomerPhotoSchema = z.object({
  mimeType: avatarMimeTypeSchema,
});

export type PresignCustomerPhotoDto = z.infer<typeof presignCustomerPhotoSchema>;

export const presignCustomerPhotoResponseSchema = z.object({
  uploadUrl: z.string().url(),
  key: z.string().min(1),
});

export type PresignCustomerPhotoResponse = z.infer<typeof presignCustomerPhotoResponseSchema>;

export const setPhoneWaiverSchema = z.object({
  waived: z.boolean(),
  reason: z.string().trim().min(1, 'Enter a reason').max(2000),
});

export type SetPhoneWaiverDto = z.infer<typeof setPhoneWaiverSchema>;

export const customerRecordSchema = customerDetailsSchema.extend({
  photoUrl: z.string().url(),
  capturedBy: z.string().nullable(),
  capturedAt: z.string(),
  updatedBy: z.string().nullable(),
  updatedAt: z.string(),
});

export type CustomerRecordResponse = z.infer<typeof customerRecordSchema>;

export const customerIdentitySchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  phone: z.string().nullable(),
  phoneVerified: z.boolean(),
  phoneVerificationWaived: z.boolean(),
  suggestedFullName: z.string().nullable(),
  record: customerRecordSchema.nullable(),
});

export type CustomerIdentity = z.infer<typeof customerIdentitySchema>;
