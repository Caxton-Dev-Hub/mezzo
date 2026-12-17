import { describe, expect, it } from 'vitest';
import { loginPath, safeRedirect } from '../lib/redirect';

describe('safeRedirect', () => {
  it('allows same-origin paths', () => {
    expect(safeRedirect('/browse?shop=1')).toBe('/browse?shop=1');
  });

  it('rejects open redirects', () => {
    expect(safeRedirect('https://evil.example')).toBe('/dashboard');
    expect(safeRedirect('//evil.example')).toBe('/dashboard');
    expect(safeRedirect('/\\evil.example')).toBe('/dashboard');
    expect(safeRedirect('javascript:alert(1)')).toBe('/dashboard');
  });

  it('uses the fallback when empty', () => {
    expect(safeRedirect(null, '/home')).toBe('/home');
    expect(safeRedirect(undefined)).toBe('/dashboard');
  });
});

describe('loginPath', () => {
  it('encodes the return target', () => {
    expect(loginPath('/scan?powerbank=x&y=1')).toBe('/login?redirectTo=%2Fscan%3Fpowerbank%3Dx%26y%3D1');
  });
});
