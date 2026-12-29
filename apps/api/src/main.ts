process.env.TZ = 'UTC';

import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { AppLoggerService } from './platform/common/logger/app-logger.service';
import { bootstrapTracing } from './platform/observability/tracing-bootstrap';

if (process.env.OTEL_ENABLED === 'true') {
  bootstrapTracing(process.env.OTEL_SERVICE_NAME ?? 'mezzo-api');
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bufferLogs: true,
  });
  app.useLogger(app.get(AppLoggerService));
  configureApp(app);
  const port = app.get(ConfigService).get<number>('PORT', 3000);
  await app.listen(port);
}

void bootstrap();
