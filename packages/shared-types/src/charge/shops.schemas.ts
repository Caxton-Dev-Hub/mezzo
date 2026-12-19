import { z } from 'zod';
import { avatarMimeTypeSchema } from '../profiles/profile.schemas';

export const presignVerificationPhotoSchema = z.object({
  mimeType: avatarMimeTypeSchema,
});

export type PresignVerificationPhotoDto = z.infer<typeof presignVerificationPhotoSchema>;

export const presignVerificationPhotoResponseSchema = z.object({
  uploadUrl: z.string().url(),
  key: z.string().min(1),
});

export type PresignVerificationPhotoResponse = z.infer<typeof presignVerificationPhotoResponseSchema>;

export const shopDirectoryEntrySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  location: z.string(),
});

export type ShopDirectoryEntry = z.infer<typeof shopDirectoryEntrySchema>;

export const createShopSchema = z.object({
  name: z.string().min(1).max(255),
  location: z.string().min(1).max(255),
});

export type CreateShopDto = z.infer<typeof createShopSchema>;

export const assignStaffSchema = z.object({
  userId: z.string().uuid(),
});

export type AssignStaffDto = z.infer<typeof assignStaffSchema>;

export const submitVerificationSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your full name').max(255),
  phoneNumber: z.string().trim().min(7, 'Enter a valid phone number').max(32),
  photoStorageKey: z.string().min(1),
});

export type SubmitVerificationDto = z.infer<typeof submitVerificationSchema>;

export const reviewVerificationSchema = z.object({
  notes: z.string().optional(),
});

export type ReviewVerificationDto = z.infer<typeof reviewVerificationSchema>;

export const deleteShopSchema = z.object({
  reason: z.string().trim().min(1).max(2000),
});

export type DeleteShopDto = z.infer<typeof deleteShopSchema>;

export const deleteShopResponseSchema = z.object({
  powerbanks: z.number().int().nonnegative(),
  rentals: z.number().int().nonnegative(),
  accessories: z.number().int().nonnegative(),
  accessorySales: z.number().int().nonnegative(),
  staffAssignments: z.number().int().nonnegative(),
});

export type DeleteShopResponse = z.infer<typeof deleteShopResponseSchema>;
