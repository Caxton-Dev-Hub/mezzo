import { z } from 'zod';
import { moneySchema } from '../money/money.schemas';

export const DEVICE_CHARGING_MAX_QUANTITY = 20;
export const DEVICE_CHARGING_MIN_PRICE_KOBO = 100;
export const DEVICE_CHARGING_MAX_PRICE_KOBO = 10_000_000;

export const chargeableDeviceSchema = z.enum(['PHONE', 'POWERBANK', 'MUSIC_BOX', 'TOUCH_LIGHT']);

export type ChargeableDevice = z.infer<typeof chargeableDeviceSchema>;

const devicePriceSchema = moneySchema.extend({
  amount: z
    .number()
    .int()
    .min(DEVICE_CHARGING_MIN_PRICE_KOBO, 'Enter a price of at least ₦1')
    .max(DEVICE_CHARGING_MAX_PRICE_KOBO, 'Enter a price of ₦100,000 or less'),
  currency: z.literal('NGN'),
});

export const updateDeviceChargingPriceSchema = z.object({ price: devicePriceSchema });

export type UpdateDeviceChargingPriceDto = z.infer<typeof updateDeviceChargingPriceSchema>;

export const deviceChargingPriceResponseSchema = z.object({
  device: chargeableDeviceSchema,
  price: moneySchema,
  updatedAt: z.string(),
});

export type DeviceChargingPriceResponse = z.infer<typeof deviceChargingPriceResponseSchema>;

export const payForDeviceChargingSchema = z.object({
  shopId: z.string().uuid('Choose a shop'),
  device: chargeableDeviceSchema,
  quantity: z.number().int().min(1).max(DEVICE_CHARGING_MAX_QUANTITY),
  unitPrice: devicePriceSchema,
  idempotencyKey: z.string().uuid(),
});

export type PayForDeviceChargingDto = z.infer<typeof payForDeviceChargingSchema>;

export const deviceChargingPaymentResponseSchema = z.object({
  id: z.string().uuid(),
  shopId: z.string().uuid(),
  customerEmail: z.string().nullable(),
  device: chargeableDeviceSchema,
  quantity: z.number().int().positive(),
  total: moneySchema,
  createdAt: z.string(),
});

export type DeviceChargingPaymentResponse = z.infer<typeof deviceChargingPaymentResponseSchema>;
