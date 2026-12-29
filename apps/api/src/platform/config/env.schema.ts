import { z } from 'zod';
import { stellarAccountIdSchema } from '@mezzo/shared-types';
import { DEFAULT_JSON_STORE_PATH } from '../database/persistence-mode';

const blankToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalString = z.preprocess(blankToUndefined, z.string().min(1).optional());
const optionalUrl = z.preprocess(blankToUndefined, z.string().url().optional());

const stringWithDefault = (fallback: string) =>
  z.preprocess(blankToUndefined, z.string().min(1).default(fallback));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  TRUSTED_PROXY_HOPS: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().nonnegative().default(1),
  ),
  CORS_ORIGINS: stringWithDefault('http://localhost:3001,http://localhost:3100'),
  WEB_APP_URL: z.string().url().default('http://localhost:3001'),
  CHARGE_APP_URL: z.string().url().default('http://localhost:3002'),
  DATABASE_URL: optionalUrl,
  JSON_STORE_PATH: stringWithDefault(DEFAULT_JSON_STORE_PATH),
  REDIS_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(2592000),
  BOOTSTRAP_ADMIN_EMAILS: z.string().default(''),
  AUTH_RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(60),
  EMAIL_VERIFICATION_CODE_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  EMAIL_VERIFICATION_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  PHONE_VERIFICATION_CODE_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  PHONE_VERIFICATION_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  GOOGLE_AUTH_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  GOOGLE_CLIENT_ID: optionalString,
  VERIFICATION_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  KYC_TIER_1_CAP_KOBO: z.coerce.number().int().positive().default(50_000_000),
  KYC_TIER_2_CAP_KOBO: z.coerce.number().int().positive().default(500_000_000),
  KYC_VERIFICATION_EXEMPT_THRESHOLD_KOBO: z.coerce.number().int().positive().default(10_000_000),
  ESCROW_INVITE_EXPIRY_HOURS: z.coerce.number().int().positive().default(72),
  QUEUE_ENQUEUE_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
  ADMIN_RISK_UNSHIPPED_HOURS: z.coerce.number().int().positive().default(48),
  ADMIN_RISK_STALE_PAYOUT_HOURS: z.coerce.number().int().positive().default(24),
  ADMIN_RISK_STALE_INTENT_HOURS: z.coerce.number().int().positive().default(6),
  ADMIN_RISK_UNSETTLED_HOURS: z.coerce.number().int().positive().default(1),
  S3_ENDPOINT: z.string().url(),
  S3_PUBLIC_ENDPOINT: optionalUrl,
  S3_REGION: stringWithDefault('us-east-1'),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  S3_PRESIGN_EXPIRY_SECONDS: z.coerce.number().int().positive().default(900),
  EVIDENCE_TIMESTAMP_DRIFT_HOURS: z.coerce.number().int().positive().default(720),
  DISPUTE_EVIDENCE_WINDOW_HOURS: z.coerce.number().int().positive().default(72),
  PAYMENT_PROVIDER: z.preprocess(
    blankToUndefined,
    z.enum(['fake', 'paystack', 'flutterwave']).optional(),
  ),
  PAYSTACK_SECRET_KEY: optionalString,
  PAYSTACK_BASE_URL: z.string().url().default('https://api.paystack.co'),
  FLUTTERWAVE_SECRET_KEY: optionalString,
  FLUTTERWAVE_SECRET_HASH: optionalString,
  FLUTTERWAVE_BASE_URL: z.string().url().default('https://api.flutterwave.com/v3'),
  FLUTTERWAVE_PROXY_URL: optionalUrl,
  STELLAR_MODE: z.enum(['off', 'dev', 'live']).default('off'),
  STELLAR_NETWORK: z.enum(['testnet', 'public']).default('testnet'),
  STELLAR_ASSET_CODE: z.preprocess(blankToUndefined, z.string().min(1).max(12).default('USDC')),
  STELLAR_ASSET_ISSUER: z.preprocess(blankToUndefined, stellarAccountIdSchema.optional()),
  STELLAR_HORIZON_URL: z.string().url().default('https://horizon-testnet.stellar.org'),
  STELLAR_CUSTODY_SECRET: optionalString,
  ARBITRATION_PROVIDER: z.enum(['fake', 'live']).default('fake'),
  ARBITRATION_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.75),
  ANTHROPIC_API_KEY: optionalString,
  ANTHROPIC_MODEL: stringWithDefault('claude-sonnet-5'),
  OPENAI_API_KEY: optionalString,
  OPENAI_MODEL: stringWithDefault('gpt-4o-mini'),
  NOTIFICATION_EMAIL_PROVIDER: z.enum(['fake', 'resend']).default('fake'),
  NOTIFICATION_SMS_PROVIDER: z.enum(['fake', 'termii']).default('fake'),
  NOTIFICATION_QUEUE_ATTEMPTS: z.coerce.number().int().positive().default(5),
  NOTIFICATION_QUEUE_BACKOFF_MS: z.coerce.number().int().positive().default(30_000),
  NOTIFICATION_QUEUE_ENQUEUE_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
  INSPECTION_ENDING_SOON_LEAD_HOURS: z.coerce.number().int().positive().default(6),
  RESEND_API_KEY: optionalString,
  RESEND_FROM_EMAIL: stringWithDefault('notifications@mezzo.app'),
  TERMII_API_KEY: optionalString,
  TERMII_BASE_URL: z
    .string()
    .url()
    .default('https://api.ng.termii.com')
    .transform((url) => url.replace(/\/+$/, '')),
  TERMII_SENDER_ID: stringWithDefault('Mezzo'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  OTEL_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  OTEL_SERVICE_NAME: stringWithDefault('mezzo-api'),
  WHATSAPP_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  WHATSAPP_TRANSACTIONAL_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  WHATSAPP_CLIENT_PROVIDER: z.enum(['fake', 'meta']).default('fake'),
  WHATSAPP_API_BASE_URL: z.string().url().default('https://graph.facebook.com/v20.0'),
  WHATSAPP_ACCESS_TOKEN: optionalString,
  WHATSAPP_PHONE_NUMBER_ID: optionalString,
  WHATSAPP_BUSINESS_ACCOUNT_ID: optionalString,
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: optionalString,
  WHATSAPP_APP_SECRET: optionalString,
  WHATSAPP_LINK_CODE_TTL_MINUTES: z.coerce.number().int().positive().default(10),
  WHATSAPP_LINK_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  WHATSAPP_PIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
  WHATSAPP_PIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),
  WHATSAPP_SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  WHATSAPP_MESSAGE_DEDUPE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
});

type PaymentProviderSetting = NonNullable<z.infer<typeof envSchema>['PAYMENT_PROVIDER']>;

const PAYMENT_PROVIDER_CREDENTIALS: Record<PaymentProviderSetting, readonly (keyof z.infer<typeof envSchema>)[]> = {
  fake: [],
  paystack: ['PAYSTACK_SECRET_KEY'],
  flutterwave: ['FLUTTERWAVE_SECRET_KEY', 'FLUTTERWAVE_SECRET_HASH'],
};

const TEMPLATE_PLACEHOLDER = /change[-_]me|(^|[-_])your[-_]/i;

const SIGNING_SECRETS = [
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'PAYSTACK_SECRET_KEY',
  'FLUTTERWAVE_SECRET_KEY',
  'FLUTTERWAVE_SECRET_HASH',
] as const;

export const configSchema = envSchema.superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production') {
    for (const key of SIGNING_SECRETS) {
      if (TEMPLATE_PLACEHOLDER.test(env[key] ?? '')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} still holds the placeholder from the env template; set a real value, or leave it blank if the provider is unused`,
        });
      }
    }
  }

  if (env.NODE_ENV === 'production' && !env.PAYMENT_PROVIDER) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['PAYMENT_PROVIDER'],
      message:
        'PAYMENT_PROVIDER must be set explicitly when NODE_ENV is "production"; use "fake" only for a demo that takes no real money',
    });
  }

  for (const key of PAYMENT_PROVIDER_CREDENTIALS[env.PAYMENT_PROVIDER ?? 'fake']) {
    if (!env[key]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required when PAYMENT_PROVIDER is "${env.PAYMENT_PROVIDER}"`,
      });
    }
  }

  if (env.NODE_ENV === 'production' && !env.DATABASE_URL) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DATABASE_URL'],
      message:
        'DATABASE_URL is required when NODE_ENV is "production"; the JSON file store is for local development only',
    });
  }

  if (env.GOOGLE_AUTH_ENABLED && !env.GOOGLE_CLIENT_ID) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['GOOGLE_CLIENT_ID'],
      message: 'GOOGLE_CLIENT_ID is required when GOOGLE_AUTH_ENABLED is "true"',
    });
  }

  if (env.STELLAR_MODE !== 'off' && !env.STELLAR_ASSET_ISSUER) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['STELLAR_ASSET_ISSUER'],
      message: 'STELLAR_ASSET_ISSUER is required when STELLAR_MODE is not "off"',
    });
  }

  if (env.STELLAR_MODE === 'live' && !env.STELLAR_CUSTODY_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['STELLAR_CUSTODY_SECRET'],
      message: 'STELLAR_CUSTODY_SECRET is required when STELLAR_MODE is "live"',
    });
  }

  if (env.NODE_ENV === 'production' && env.STELLAR_MODE === 'dev') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['STELLAR_MODE'],
      message:
        'STELLAR_MODE "dev" runs against a simulated network and must never be enabled in production',
    });
  }

  if (env.WHATSAPP_ENABLED) {
    for (const key of ['WHATSAPP_WEBHOOK_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'] as const) {
      if (!env[key]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} is required when WHATSAPP_ENABLED is "true"`,
        });
      }
    }
  }

  if (env.WHATSAPP_CLIENT_PROVIDER === 'meta') {
    for (const key of ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'] as const) {
      if (!env[key]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} is required when WHATSAPP_CLIENT_PROVIDER is "meta"`,
        });
      }
    }
  }
}).transform((env) => ({ ...env, PAYMENT_PROVIDER: env.PAYMENT_PROVIDER ?? ('fake' as const) }));

export type Env = z.infer<typeof configSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = configSchema.safeParse(config);

  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${result.error.toString()}`);
  }

  return result.data;
}
