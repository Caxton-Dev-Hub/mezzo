import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { WebhookSignatureService } from './webhook-signature.service';
import { InvalidWebhookSignatureError } from './errors/invalid-webhook-signature.error';

const SECRET = 'unit-test-paystack-secret';
const FLUTTERWAVE_SECRET_HASH = 'unit-test-flutterwave-hash';

function buildService(secret = SECRET): WebhookSignatureService {
  const configService = { get: jest.fn().mockReturnValue(secret) } as unknown as ConfigService;
  return new WebhookSignatureService(configService);
}

function sign(body: Buffer): string {
  return createHmac('sha512', SECRET).update(body).digest('hex');
}

describe('WebhookSignatureService.verifyPaystack', () => {
  it('accepts a signature computed correctly over the raw body', () => {
    const service = buildService();
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success' }));

    expect(() => service.verifyPaystack(rawBody, sign(rawBody))).not.toThrow();
  });

  it('rejects a missing signature header', () => {
    const service = buildService();
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success' }));

    expect(() => service.verifyPaystack(rawBody, undefined)).toThrow(InvalidWebhookSignatureError);
  });

  it('rejects a signature computed with the wrong secret', () => {
    const service = buildService();
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success' }));
    const wrongSignature = createHmac('sha512', 'a-different-secret').update(rawBody).digest('hex');

    expect(() => service.verifyPaystack(rawBody, wrongSignature)).toThrow(InvalidWebhookSignatureError);
  });

  it('rejects a signature that does not match a tampered body', () => {
    const service = buildService();
    const originalBody = Buffer.from(JSON.stringify({ event: 'charge.success', data: { amount: 1000 } }));
    const signature = sign(originalBody);
    const tamperedBody = Buffer.from(JSON.stringify({ event: 'charge.success', data: { amount: 999999 } }));

    expect(() => service.verifyPaystack(tamperedBody, signature)).toThrow(InvalidWebhookSignatureError);
  });

  it('rejects a non-hex signature without throwing from the buffer comparison itself', () => {
    const service = buildService();
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success' }));

    expect(() => service.verifyPaystack(rawBody, 'not-a-valid-hex-signature-zz')).toThrow(
      InvalidWebhookSignatureError,
    );
  });
});

describe('WebhookSignatureService.verifyFlutterwave', () => {
  it('accepts the configured secret hash', () => {
    const service = buildService(FLUTTERWAVE_SECRET_HASH);

    expect(() => service.verifyFlutterwave(FLUTTERWAVE_SECRET_HASH)).not.toThrow();
  });

  it('rejects a missing verif-hash header', () => {
    const service = buildService(FLUTTERWAVE_SECRET_HASH);

    expect(() => service.verifyFlutterwave(undefined)).toThrow(InvalidWebhookSignatureError);
  });

  it('rejects a hash that does not match', () => {
    const service = buildService(FLUTTERWAVE_SECRET_HASH);

    expect(() => service.verifyFlutterwave('a-different-hash')).toThrow(
      InvalidWebhookSignatureError,
    );
  });

  it('rejects a hash of a different length without throwing from the comparison itself', () => {
    const service = buildService(FLUTTERWAVE_SECRET_HASH);

    expect(() => service.verifyFlutterwave(`${FLUTTERWAVE_SECRET_HASH}-extra`)).toThrow(
      InvalidWebhookSignatureError,
    );
  });
});

describe('WebhookSignatureService without a configured secret', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success' }));

  it.each(['', '   '])('rejects a paystack body signed with the blank key %j', (blank) => {
    const signature = createHmac('sha512', blank).update(body).digest('hex');

    expect(() => buildService(blank).verifyPaystack(body, signature)).toThrow(
      InvalidWebhookSignatureError,
    );
  });

  it('rejects a flutterwave webhook when its hash is blank', () => {
    expect(() => buildService('   ').verifyFlutterwave('   ')).toThrow(
      InvalidWebhookSignatureError,
    );
  });

  it('rejects rather than failing internally when the secret is unset', () => {
    const configService = { get: jest.fn() } as unknown as ConfigService;
    const service = new WebhookSignatureService(configService);

    expect(() => service.verifyPaystack(body, 'ab')).toThrow(InvalidWebhookSignatureError);
    expect(() => service.verifyFlutterwave('ab')).toThrow(InvalidWebhookSignatureError);
  });
});
