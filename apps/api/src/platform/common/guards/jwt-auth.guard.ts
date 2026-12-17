import type { Request } from 'express';
import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { AuthenticatedUser } from '../types/authenticated-user';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { UserRole } from '../../identity/users/entities/user-role.enum';
import { RedisService } from '../../redis/redis.service';
import { accessTokenCutoffKey } from '../auth/access-token-cutoff';

interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  iat: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractToken(request);

    if (!token) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Missing access token');
    }

    const payload = await this.verify(token);
    if (!payload || (await this.issuedBeforeCutoff(payload))) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Invalid or expired access token');
    }

    request.user = { id: payload.sub, role: payload.role };
    return true;
  }

  private async verify(token: string): Promise<AccessTokenPayload | null> {
    try {
      return await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      return null;
    }
  }

  private async issuedBeforeCutoff(payload: AccessTokenPayload): Promise<boolean> {
    try {
      const cutoff = await this.redis.get(accessTokenCutoffKey(payload.sub));
      return cutoff !== null && payload.iat < Number(cutoff);
    } catch (error) {
      this.logger.warn(`Redis unavailable, skipping access-token cutoff check: ${(error as Error).message}`);
      return false;
    }
  }

  private extractToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return undefined;
    }
    return header.slice('Bearer '.length);
  }
}
