import { BadRequestException } from '@nestjs/common';
import { UuidValidationPipe } from './uuid-validation.pipe';

describe('UuidValidationPipe', () => {
  const pipe = new UuidValidationPipe();

  it.each([
    ['a version 4 id', '3f2b8c1e-7a4d-4e6f-9b21-5c8d7e6f1a2b'],
    ['a version 7 id', '0190a6c2-5b7e-7c3d-8f1a-2b3c4d5e6f70'],
    ['a seeded id without version or variant bits', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],
  ])('accepts %s', (_description, id) => {
    expect(pipe.transform(id)).toBe(id);
  });

  it.each([
    ['an empty string', ''],
    ['a slug', 'vi-shopping-mall'],
    ['a truncated id', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb'],
    ['non-hex characters', 'gggggggg-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],
    ['trailing content', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/x'],
  ])('rejects %s', (_description, id) => {
    expect(() => pipe.transform(id)).toThrow(BadRequestException);
  });
});
