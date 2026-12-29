import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';

export function configureApp(app: NestExpressApplication): void {
  const configService = app.get(ConfigService);
  app.set('trust proxy', configService.getOrThrow<number>('TRUSTED_PROXY_HOPS'));
  app.enableCors({
    origin: configService.getOrThrow<string>('CORS_ORIGINS').split(','),
    credentials: true,
  });
}
