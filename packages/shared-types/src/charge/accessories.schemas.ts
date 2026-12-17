import { z } from 'zod';

const accessoryPriceSchema = z
  .number({ invalid_type_error: 'Enter a price in naira, e.g. 1500' })
  .int('Enter a price in naira, e.g. 1500')
  .min(0, 'Enter a price in naira, e.g. 1500');

const stockLevelSchema = z
  .number({ invalid_type_error: 'Enter a whole number' })
  .int('Enter a whole number')
  .min(0, 'Enter a whole number');

export const createAccessorySchema = z.object({
  shopId: z.string().uuid('Choose a shop'),
  name: z.string().trim().min(1, 'Give the accessory a name').max(255),
  priceAmount: accessoryPriceSchema,
  priceCurrency: z.enum(['NGN', 'USD']),
  stockLevel: stockLevelSchema,
});

export type CreateAccessoryDto = z.infer<typeof createAccessorySchema>;

export const updateAccessorySchema = createAccessorySchema.omit({ shopId: true }).partial();

export type UpdateAccessoryDto = z.infer<typeof updateAccessorySchema>;

export const recordSaleSchema = z.object({
  accessoryId: z.string().uuid('Choose an accessory'),
  quantity: z.number().int().min(1, 'At least 1').max(99),
});

export type RecordSaleDto = z.infer<typeof recordSaleSchema>;
