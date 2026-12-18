import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedUser } from '../types/authenticated-user';
import { RedisService } from '../../redis/redis.service';

export const RATE_LIMIT_KEY = 'rateLimit';

export interface RateLimitConfig {
  points: number;
  duration: number;
  keyPrefix: string;
  blockDuration?: number;
}

export const RateLimit = (config: RateLimitConfig) => Reflect.metadata(RATE_LIMIT_KEY, config);

@Injectable()
export class OperationRateLimitGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.get<RateLimitConfig>(RATE_LIMIT_KEY, context.getHandler());

    if (!config) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user) {
      return true;
    }

    const key = `${config.keyPrefix}:${user.id}`;
    const redis = this.redisService;

    const blockKey = `${key}:blocked`;
    const isBlocked = await redis.get(blockKey);

    if (isBlocked) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please try again later.',
          retryAfter: await redis.ttl(blockKey),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const current = await redis.incr(key);

    if (current === 1) {
      await redis.expire(key, config.duration);
    }

    if (current > config.points) {
      if (config.blockDuration) {
        await redis.setex(blockKey, config.blockDuration, '1');
      }

      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please try again later.',
          retryAfter: config.blockDuration || (await redis.ttl(key)),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
