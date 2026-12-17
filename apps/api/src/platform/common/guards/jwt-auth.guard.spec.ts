import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthenticatedUser } from '../types/authenticated-user';
import { UserRole } from '../../identity/users/entities/user-role.enum';
import { RedisService } from '../../redis/redis.service';

interface RequestLike {
  headers: Record<string, string | undefined>;
  user?: AuthenticatedUser;
}

function buildContext(request: RequestLike): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

interface Harness {
  guard: JwtAuthGuard;
  verifyAsync: jest.Mock;
  redisGet: jest.Mock;
}

const ISSUED_AT = 1_800_000_000;

function buildHarness(options: { isPublic?: boolean } = {}): Harness {
  const verifyAsync = jest.fn().mockResolvedValue({ sub: 'user-1', role: UserRole.USER, iat: ISSUED_AT });
  const redisGet = jest.fn().mockResolvedValue(null);
  const jwtService = { verifyAsync } as unknown as JwtService;

  const configService = {
    getOrThrow: jest.fn().mockReturnValue('access-secret'),
  } as unknown as ConfigService;

  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(options.isPublic ?? false),
  } as unknown as Reflector;

  const redis = { get: redisGet } as unknown as RedisService;

  return { guard: new JwtAuthGuard(jwtService, configService, reflector, redis), verifyAsync, redisGet };
}

describe('JwtAuthGuard on protected routes', () => {
  it('refuses a request with no authorization header', async () => {
    const harness = buildHarness();

    await expect(harness.guard.canActivate(buildContext({ headers: {} }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuses an authorization header that is not a bearer token', async () => {
    const harness = buildHarness();

    await expect(
      harness.guard.canActivate(buildContext({ headers: { authorization: 'Basic abc' } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(harness.verifyAsync).not.toHaveBeenCalled();
  });

  it('refuses an invalid or expired token', async () => {
    const harness = buildHarness();
    harness.verifyAsync.mockRejectedValue(new Error('jwt expired'));

    await expect(
      harness.guard.canActivate(buildContext({ headers: { authorization: 'Bearer stale' } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches the authenticated user to the request on success', async () => {
    const harness = buildHarness();
    const request: RequestLike = { headers: { authorization: 'Bearer good' } };

    await expect(harness.guard.canActivate(buildContext(request))).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'user-1', role: UserRole.USER });
  });

  it('carries the role from the token onto the request', async () => {
    const harness = buildHarness();
    harness.verifyAsync.mockResolvedValue({ sub: 'admin-1', role: UserRole.ADMIN });
    const request: RequestLike = { headers: { authorization: 'Bearer good' } };

    await harness.guard.canActivate(buildContext(request));

    expect(request.user?.role).toBe(UserRole.ADMIN);
  });

  it('verifies the token against the configured access secret', async () => {
    const harness = buildHarness();

    await harness.guard.canActivate(buildContext({ headers: { authorization: 'Bearer good' } }));

    expect(harness.verifyAsync).toHaveBeenCalledWith('good', { secret: 'access-secret' });
  });
});

describe('JwtAuthGuard on public routes', () => {
  it('lets an anonymous request through', async () => {
    const harness = buildHarness({ isPublic: true });

    await expect(harness.guard.canActivate(buildContext({ headers: {} }))).resolves.toBe(true);
  });

  it('lets a request with a bad token through unauthenticated', async () => {
    const harness = buildHarness({ isPublic: true });
    harness.verifyAsync.mockRejectedValue(new Error('jwt malformed'));
    const request: RequestLike = { headers: { authorization: 'Bearer junk' } };

    await expect(harness.guard.canActivate(buildContext(request))).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('still identifies the caller when a valid token is present', async () => {
    const harness = buildHarness({ isPublic: true });
    const request: RequestLike = { headers: { authorization: 'Bearer good' } };

    await harness.guard.canActivate(buildContext(request));

    expect(request.user).toEqual({ id: 'user-1', role: UserRole.USER });
  });
});

describe('JwtAuthGuard access-token cutoff', () => {
  const request = (): RequestLike => ({ headers: { authorization: 'Bearer good' } });

  it('refuses a token issued before the user was suspended or had their role changed', async () => {
    const harness = buildHarness();
    harness.redisGet.mockResolvedValue(String(ISSUED_AT + 1));

    await expect(harness.guard.canActivate(buildContext(request()))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(harness.redisGet).toHaveBeenCalledWith('auth:access-cutoff:user-1');
  });

  it('accepts a token issued at or after the cutoff, so a refreshed session works straight away', async () => {
    const harness = buildHarness();
    harness.redisGet.mockResolvedValue(String(ISSUED_AT));

    await expect(harness.guard.canActivate(buildContext(request()))).resolves.toBe(true);
  });

  it('treats a cut-off token on a public route as anonymous', async () => {
    const harness = buildHarness({ isPublic: true });
    harness.redisGet.mockResolvedValue(String(ISSUED_AT + 1));
    const req = request();

    await expect(harness.guard.canActivate(buildContext(req))).resolves.toBe(true);
    expect(req.user).toBeUndefined();
  });

  it('keeps serving requests when Redis is unavailable', async () => {
    const harness = buildHarness();
    harness.redisGet.mockRejectedValue(new Error('connection refused'));

    await expect(harness.guard.canActivate(buildContext(request()))).resolves.toBe(true);
  });
});
