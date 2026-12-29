import { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { S3StorageProvider } from './s3-storage.provider';
import { UploadTooLargeError } from './upload-too-large.error';

const CONFIG: Record<string, unknown> = {
  S3_BUCKET: 'mezzo-evidence',
  S3_PRESIGN_EXPIRY_SECONDS: 900,
  S3_REGION: 'us-east-1',
  S3_FORCE_PATH_STYLE: true,
  S3_ACCESS_KEY_ID: 'mezzo',
  S3_SECRET_ACCESS_KEY: 'mezzo-minio-secret',
};

function buildProvider(overrides: Record<string, unknown>): S3StorageProvider {
  const values = { ...CONFIG, ...overrides };
  const configService = {
    getOrThrow: (key: string): unknown => {
      if (!(key in values)) {
        throw new Error(`missing config key ${key}`);
      }
      return values[key];
    },
    get: (key: string): unknown => values[key],
  } as unknown as ConfigService;

  return new S3StorageProvider(configService);
}

describe('S3StorageProvider presign endpoint', () => {
  it('signs upload URLs against S3_ENDPOINT when no public endpoint is configured', async () => {
    const provider = buildProvider({ S3_ENDPOINT: 'http://localhost:9000' });

    const url = await provider.getPresignedUploadUrl('evidence/abc', 'image/jpeg');

    expect(url).toContain('http://localhost:9000/mezzo-evidence/evidence/abc');
  });

  it('signs upload URLs against S3_PUBLIC_ENDPOINT when the browser reaches S3 elsewhere', async () => {
    const provider = buildProvider({
      S3_ENDPOINT: 'http://minio:9000',
      S3_PUBLIC_ENDPOINT: 'http://localhost:9000',
    });

    const url = await provider.getPresignedUploadUrl('evidence/abc', 'image/jpeg');

    expect(url).toContain('http://localhost:9000/mezzo-evidence/evidence/abc');
    expect(url).not.toContain('minio:9000');
  });

  it('ignores a blank public endpoint and falls back to S3_ENDPOINT', async () => {
    const provider = buildProvider({
      S3_ENDPOINT: 'http://minio:9000',
      S3_PUBLIC_ENDPOINT: '',
    });

    const url = await provider.getPresignedUploadUrl('evidence/abc', 'image/jpeg');

    expect(url).toContain('http://minio:9000/mezzo-evidence/evidence/abc');
  });

  it('signs download URLs against the public endpoint too', async () => {
    const provider = buildProvider({
      S3_ENDPOINT: 'http://minio:9000',
      S3_PUBLIC_ENDPOINT: 'http://localhost:9000',
    });

    const url = await provider.getPresignedDownloadUrl('evidence/abc');

    expect(url).toContain('http://localhost:9000/mezzo-evidence/evidence/abc');
  });
});

describe('S3StorageProvider.readUpload', () => {
  function providerHolding(bytes: number, contentLength: number | undefined) {
    const provider = buildProvider({ S3_ENDPOINT: 'http://localhost:9000' });
    const body = Readable.from([Buffer.alloc(bytes)]);
    const send = jest.spyOn(S3Client.prototype, 'send') as unknown as jest.SpyInstance<
      Promise<unknown>,
      [unknown]
    >;
    send.mockImplementation((command) =>
      Promise.resolve(command instanceof GetObjectCommand ? { Body: body, ContentLength: contentLength } : {}),
    );
    return { provider, body, send };
  }

  afterEach(() => jest.restoreAllMocks());

  it('returns an upload that is exactly at the limit', async () => {
    const { provider } = providerHolding(10, 10);

    await expect(provider.readUpload('kyc/abc', 10)).resolves.toHaveLength(10);
  });

  it.each([11, undefined])('drops an upload of %p bytes over a 10 byte limit without reading it', async (length) => {
    const { provider, body, send } = providerHolding(11, length);

    await expect(provider.readUpload('kyc/abc', 10)).rejects.toBeInstanceOf(UploadTooLargeError);
    expect(body.destroyed).toBe(true);
    expect(send).toHaveBeenLastCalledWith(expect.any(DeleteObjectCommand));
  });
});
