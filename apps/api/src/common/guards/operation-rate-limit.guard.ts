import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '../../redis/redis.service';

export const RATE_LIMIT_KEY = 'rateLimit';

export interface RateLimitConfig {
  points: number; // Number of allowed requests
  duration: number; // Time window in seconds
  keyPrefix: string; // Redis key prefix
  blockDuration?: number; // Block duration in seconds after limit exceeded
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
      return true; // No rate limit configured
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      return true; // Rate limit only applies to authenticated users
    }

    const key = `${config.keyPrefix}:${user.id}`;
    const redis = this.redisService;

    // Check if user is currently blocked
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

    // Increment counter
    const current = await redis.incr(key);

    if (current === 1) {
      // First request in window, set expiration
      await redis.expire(key, config.duration);
    }

    if (current > config.points) {
      // Block user if blockDuration is specified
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
