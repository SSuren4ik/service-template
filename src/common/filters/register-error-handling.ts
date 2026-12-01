import type { INestApplication } from '@nestjs/common';
import { AppLogger } from '../logger/app.logger';
import { DomainExceptionFilter } from './domain-exception.filter';
import { requestTiming } from '../errors/request-timing.middleware';
import { createRequestLogger } from '../observability/request-log.middleware';

/**
 * Registers the global HTTP observability layer: request timing (for the
 * filter's duration), the PII-safe access log of finished responses and the
 * catch-all `DomainExceptionFilter`.
 *
 * Shared by `main.ts` and the e2e suites, which build their own Nest
 * applications and would otherwise fall back to the framework defaults.
 */
export function registerErrorHandling(app: INestApplication): void {
  const logger = app.get(AppLogger);

  app.use(requestTiming);
  app.use(createRequestLogger(logger));
  app.useGlobalFilters(new DomainExceptionFilter(logger));
}
