import { fromBuffer } from 'file-type';

const ASF_SIGNATURE = Buffer.from('3026b2758e66cf11a6d9', 'hex');

export async function detectMime(buffer: Buffer): Promise<string | null> {
  if (buffer.subarray(0, ASF_SIGNATURE.length).equals(ASF_SIGNATURE)) {
    return null;
  }
  const detected = await fromBuffer(buffer);
  return detected?.mime ?? null;
}
