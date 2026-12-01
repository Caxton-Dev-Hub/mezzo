import { z } from 'zod';

export const rentalPricingResponseSchema = z.object({
  id: z.string().uuid(),
  base_rate_amount: z.number().int(),
  base_rate_currency: z.string(),
  hourly_overage_amount: z.number().int(),
  max_overage_amount: z.number().int(),
  rental_duration_ms: z.number().int(),
  effective_from: z.string().datetime(),
  created_by: z.string().uuid(),
  created_at: z.string().datetime(),
});

export type RentalPricingResponse = z.infer<typeof rentalPricingResponseSchema>;

export const updatePricingSchema = z.object({
  base_rate_amount: z.number().int().min(100).max(100_000_000),
  hourly_overage_amount: z.number().int().min(0).max(10_000_000),
  max_overage_amount: z.number().int().min(0),
  // rental_duration_ms: 1 hour (3600000ms) to 7 days (604800000ms)
  rental_duration_ms: z.number().int().min(3_600_000).max(604_800_000).optional(),
  // effective_from must be at least 60 seconds in the future to prevent race conditions
  // between admin updates and cached pricing expiry (60-second TTL)
  effective_from: z.string().datetime().refine(val => new Date(val) > new Date(Date.now() + 60_000), {
    message: 'effective_from must be at least 1 minute in the future',
  }),
  reason: z.string().min(10).max(500),
}).refine(d => d.max_overage_amount >= d.hourly_overage_amount, {
  message: 'max_overage_amount must be >= hourly_overage_amount',
  path: ['max_overage_amount'],
});

export type UpdatePricingDto = z.infer<typeof updatePricingSchema>;
