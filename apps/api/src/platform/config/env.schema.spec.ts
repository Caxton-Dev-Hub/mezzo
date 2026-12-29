import { validateEnv } from './env.schema';

function baseEnv(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    S3_ENDPOINT: 'http://localhost:9000',
    S3_ACCESS_KEY_ID: 'minio',
    S3_SECRET_ACCESS_KEY: 'minio-secret',
    S3_BUCKET: 'mezzo-evidence',
    PAYSTACK_SECRET_KEY: 'sk_test_123',
    ...overrides,
  };
}

describe('validateEnv defaults', () => {
  it('boots a local development configuration from the minimum set of variables', () => {
    const env = validateEnv(baseEnv());

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.PAYMENT_PROVIDER).toBe('fake');
    expect(env.CHARGE_APP_URL).toBe('http://localhost:3002');
  });

  it('coerces numeric variables out of their string form', () => {
    const env = validateEnv(baseEnv({ PORT: '8080', JWT_ACCESS_TTL_SECONDS: '300' }));

    expect(env.PORT).toBe(8080);
    expect(env.JWT_ACCESS_TTL_SECONDS).toBe(300);
  });

  it.each([
    [undefined, 1],
    ['', 1],
    ['0', 0],
    ['2', 2],
  ])('reads TRUSTED_PROXY_HOPS=%p as %p hops', (value, hops) => {
    expect(validateEnv(baseEnv({ TRUSTED_PROXY_HOPS: value })).TRUSTED_PROXY_HOPS).toBe(hops);
  });

  it('drops the trailing slash from the Termii base url as the dashboard shows it', () => {
    const env = validateEnv(baseEnv({ TERMII_BASE_URL: 'https://v4.api.termii.com/' }));

    expect(env.TERMII_BASE_URL).toBe('https://v4.api.termii.com');
  });

  it('turns the boolean-shaped flags into real booleans', () => {
    const env = validateEnv(baseEnv({ OTEL_ENABLED: 'true', S3_FORCE_PATH_STYLE: 'false' }));

    expect(env.OTEL_ENABLED).toBe(true);
    expect(env.S3_FORCE_PATH_STYLE).toBe(false);
  });
});

describe('validateEnv rejects malformed values', () => {
  it('rejects a missing Redis url', () => {
    const env = baseEnv();
    delete env.REDIS_URL;

    expect(() => validateEnv(env)).toThrow(/REDIS_URL/);
  });

  it('rejects a jwt secret that is too short to be safe', () => {
    expect(() => validateEnv(baseEnv({ JWT_ACCESS_SECRET: 'short' }))).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects a non-url Redis endpoint', () => {
    expect(() => validateEnv(baseEnv({ REDIS_URL: 'not-a-url' }))).toThrow(/REDIS_URL/);
  });

  it('rejects a negative port', () => {
    expect(() => validateEnv(baseEnv({ PORT: '-1' }))).toThrow(/PORT/);
  });

  it('rejects an unknown node environment', () => {
    expect(() => validateEnv(baseEnv({ NODE_ENV: 'staging' }))).toThrow(/NODE_ENV/);
  });

  it('rejects a confidence threshold outside zero to one', () => {
    expect(() => validateEnv(baseEnv({ ARBITRATION_CONFIDENCE_THRESHOLD: '1.5' }))).toThrow(
      /ARBITRATION_CONFIDENCE_THRESHOLD/,
    );
  });
});

describe('validateEnv cross-field rules', () => {
  it('asks for no payment credentials when the provider is the fake one', () => {
    const env = baseEnv();
    delete env.PAYSTACK_SECRET_KEY;

    expect(validateEnv(env).PAYMENT_PROVIDER).toBe('fake');
  });

  it('demands a paystack key when paystack is the provider', () => {
    const env = baseEnv({ PAYMENT_PROVIDER: 'paystack' });
    delete env.PAYSTACK_SECRET_KEY;

    expect(() => validateEnv(env)).toThrow(/PAYSTACK_SECRET_KEY is required/);
  });

  it('demands the full flutterwave credential set when flutterwave is the provider', () => {
    expect(() => validateEnv(baseEnv({ PAYMENT_PROVIDER: 'flutterwave' }))).toThrow(
      /FLUTTERWAVE_SECRET_KEY is required/,
    );
  });

  it('accepts a complete flutterwave configuration', () => {
    const env = validateEnv(
      baseEnv({
        PAYMENT_PROVIDER: 'flutterwave',
        FLUTTERWAVE_SECRET_KEY: 'flw-secret',
        FLUTTERWAVE_SECRET_HASH: 'flw-hash',
      }),
    );

    expect(env.PAYMENT_PROVIDER).toBe('flutterwave');
  });

  it.each([undefined, ''])('refuses to start in production when the provider is %p', (provider) => {
    expect(() =>
      validateEnv(baseEnv({ NODE_ENV: 'production', PAYMENT_PROVIDER: provider })),
    ).toThrow(/PAYMENT_PROVIDER must be set explicitly/);
  });

  it('refuses to run in production against the local json file store', () => {
    expect(() => validateEnv(baseEnv({ NODE_ENV: 'production' }))).toThrow(
      /DATABASE_URL is required when NODE_ENV is/,
    );
  });

  it('accepts production once a real database url is supplied', () => {
    const env = validateEnv(
      baseEnv({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'fake',
        DATABASE_URL: 'postgres://user:pass@db:5432/mezzo',
      }),
    );

    expect(env.NODE_ENV).toBe('production');
  });

  it('demands a client id when Google sign-in is switched on', () => {
    expect(() => validateEnv(baseEnv({ GOOGLE_AUTH_ENABLED: 'true' }))).toThrow(
      /GOOGLE_CLIENT_ID is required/,
    );
  });

  it('accepts Google sign-in with its client id', () => {
    const env = validateEnv(
      baseEnv({ GOOGLE_AUTH_ENABLED: 'true', GOOGLE_CLIENT_ID: 'google-client-id' }),
    );

    expect(env.GOOGLE_AUTH_ENABLED).toBe(true);
  });

  it('reports every problem at once rather than one per boot', () => {
    const env = baseEnv({ NODE_ENV: 'production', GOOGLE_AUTH_ENABLED: 'true' });

    expect(() => validateEnv(env)).toThrow(/DATABASE_URL/);
    expect(() => validateEnv(env)).toThrow(/GOOGLE_CLIENT_ID/);
  });
});

describe('validateEnv rejects template placeholders in production', () => {
  function productionEnv(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return baseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://mezzo:mezzo@db:5432/mezzo',
      PAYMENT_PROVIDER: 'flutterwave',
      PAYSTACK_SECRET_KEY: '',
      FLUTTERWAVE_SECRET_KEY: 'FLWSECK-0123456789abcdef-X',
      FLUTTERWAVE_SECRET_HASH: 'a-real-webhook-hash',
      ...overrides,
    });
  }

  it('boots with real secrets and the unused provider left blank', () => {
    expect(validateEnv(productionEnv()).PAYMENT_PROVIDER).toBe('flutterwave');
  });

  it.each([
    ['PAYSTACK_SECRET_KEY', 'sk_live_your_paystack_secret_key_here'],
    ['FLUTTERWAVE_SECRET_KEY', 'FLWSECK-your_flutterwave_secret_key_here'],
    ['FLUTTERWAVE_SECRET_HASH', 'your_flutterwave_webhook_hash_here'],
    ['JWT_ACCESS_SECRET', 'CHANGE_ME_TO_A_RANDOM_SECRET_AT_LEAST_32_CHARS'],
    ['JWT_REFRESH_SECRET', 'change-me-to-a-different-random-secret-32-chars'],
  ])('refuses the published placeholder for %s', (key, placeholder) => {
    expect(() => validateEnv(productionEnv({ [key]: placeholder }))).toThrow(
      new RegExp(`${key} still holds the placeholder`),
    );
  });

  it('allows a placeholder outside production', () => {
    expect(() =>
      validateEnv(baseEnv({ PAYSTACK_SECRET_KEY: 'sk_test_your_paystack_key' })),
    ).not.toThrow();
  });
});

describe('validateEnv treats a blank optional variable as unset', () => {
  it('boots when the unused WhatsApp credentials are present but empty', () => {
    const env = validateEnv(
      baseEnv({
        WHATSAPP_ACCESS_TOKEN: '',
        WHATSAPP_PHONE_NUMBER_ID: '',
        WHATSAPP_BUSINESS_ACCOUNT_ID: '',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: '',
        WHATSAPP_APP_SECRET: '',
      }),
    );

    expect(env.WHATSAPP_ACCESS_TOKEN).toBeUndefined();
  });

  it('treats a whitespace-only value as unset', () => {
    const env = validateEnv(baseEnv({ ANTHROPIC_API_KEY: '   ' }));

    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('reports a blank url as the missing variable it is, not as a malformed url', () => {
    expect(() => validateEnv(baseEnv({ NODE_ENV: 'production', DATABASE_URL: '' }))).toThrow(
      /DATABASE_URL is required when NODE_ENV is/,
    );
  });

  it.each([
    ['CORS_ORIGINS', 'http://localhost:3001,http://localhost:3100'],
    ['S3_REGION', 'us-east-1'],
    ['STELLAR_ASSET_CODE', 'USDC'],
    ['ANTHROPIC_MODEL', 'claude-sonnet-5'],
    ['OPENAI_MODEL', 'gpt-4o-mini'],
    ['RESEND_FROM_EMAIL', 'notifications@mezzo.app'],
    ['TERMII_SENDER_ID', 'Mezzo'],
    ['OTEL_SERVICE_NAME', 'mezzo-api'],
  ])('falls back to the default when %s is present but blank', (key, fallback) => {
    const env = validateEnv(baseEnv({ [key]: '' })) as unknown as Record<string, string>;

    expect(env[key]).toBe(fallback);
  });

  it('keeps a real value for a variable that also tolerates a blank one', () => {
    const env = validateEnv(baseEnv({ RESEND_FROM_EMAIL: 'notifications@mezzoescrow.xyz' }));

    expect(env.RESEND_FROM_EMAIL).toBe('notifications@mezzoescrow.xyz');
  });

  it('still demands a credential the enabled feature needs', () => {
    expect(() =>
      validateEnv(baseEnv({ WHATSAPP_ENABLED: 'true', WHATSAPP_WEBHOOK_VERIFY_TOKEN: '' })),
    ).toThrow(/WHATSAPP_WEBHOOK_VERIFY_TOKEN is required/);
  });
});
