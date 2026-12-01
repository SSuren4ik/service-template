import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { registerErrorHandling } from './common/filters/register-error-handling';
import { AppLogger } from './common/logger/app.logger';
import { appConfig } from './config/configuration';
import { setupSwagger } from './config/swagger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    // `X-Signature` covers the exact request bytes, so keep the raw body.
    rawBody: true,
  });

  const logger = app.get(AppLogger);
  app.useLogger(logger);

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );
  registerErrorHandling(app);
  app.enableShutdownHooks();
  setupSwagger(app);

  const config = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  await app.listen(config.port);

  logger.log({ msg: 'server_listening', port: config.port });
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(
    `${JSON.stringify({
      ts: new Date().toISOString(),
      level: 'fatal',
      msg: 'bootstrap_failed',
      error: message,
    })}\n`,
  );
  process.exitCode = 1;
});
