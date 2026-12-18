import { detectMime } from './detect-mime';

const ASF_HEADER = Buffer.from('3026b2758e66cf11a6d900aa0062ce6c', 'hex');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('detectMime', () => {
  it('identifies a real image', async () => {
    await expect(detectMime(PNG)).resolves.toBe('image/png');
  });

  it('rejects Windows Media files before the parser that can hang on them', async () => {
    await expect(detectMime(Buffer.concat([ASF_HEADER, Buffer.alloc(64)]))).resolves.toBeNull();
  });
});
