import { registerAs } from '@nestjs/config';
import type { LogLevelName, NodeEnvName } from './env.validation';

function asNumber(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const appConfig = registerAs('app', () => ({
  nodeEnv: (process.env.NODE_ENV ?? 'development') as NodeEnvName,
  /** Service name: used in logs, in the OpenAPI title and in `/health`. */
  serviceName: process.env.SERVICE_NAME ?? 'service',
  port: asNumber(process.env.PORT, 3000),
  logLevel: (process.env.LOG_LEVEL ?? 'info') as LogLevelName,
}));

export const databaseConfig = registerAs('database', () => ({
  url: process.env.DATABASE_URL ?? '',
}));

/**
 * Credentials of the platform that calls this service. They are the only
 * source of truth for the signature guard and are never logged.
 */
export const platformConfig = registerAs('platform', () => ({
  apiKey: process.env.PLATFORM_API_KEY ?? '',
  hmacSecret: process.env.PLATFORM_HMAC_SECRET ?? '',
  hmacWindowSeconds: asNumber(process.env.PLATFORM_HMAC_WINDOW_SECONDS, 300),
  idempotencyTtlHours: asNumber(process.env.IDEMPOTENCY_TTL_HOURS, 24),
}));

/**
 * Outbound provider (PSP, bank, aggregator). Rename the namespace to the
 * concrete provider of the service; the template keeps it neutral.
 */
export const providerConfig = registerAs('provider', () => ({
  baseUrl: (process.env.PROVIDER_BASE_URL ?? '').replace(/\/+$/, ''),
  clientId: process.env.PROVIDER_CLIENT_ID ?? '',
  clientSecret: process.env.PROVIDER_CLIENT_SECRET ?? '',
  timeoutMs: asNumber(process.env.PROVIDER_TIMEOUT_MS, 10_000),
  maxRetries: asNumber(process.env.PROVIDER_MAX_RETRIES, 2),
  retryBaseDelayMs: asNumber(process.env.PROVIDER_RETRY_BASE_DELAY_MS, 250),
  retryMaxDelayMs: asNumber(process.env.PROVIDER_RETRY_MAX_DELAY_MS, 5_000),
  connections: asNumber(process.env.PROVIDER_CONNECTIONS, 20),
}));

/** Outbound webhooks to the platform about local state changes. */
export const webhookConfig = registerAs('webhook', () => ({
  enabled: (process.env.WEBHOOKS_ENABLED ?? 'true') !== 'false',
  url: process.env.PLATFORM_WEBHOOK_URL ?? '',
  secret: process.env.PLATFORM_WEBHOOK_SECRET ?? '',
  timeoutMs: asNumber(process.env.WEBHOOK_TIMEOUT_MS, 5_000),
  maxAttempts: asNumber(process.env.WEBHOOK_MAX_ATTEMPTS, 8),
  retryBaseDelayMs: asNumber(process.env.WEBHOOK_RETRY_BASE_DELAY_MS, 1_000),
  retryMaxDelayMs: asNumber(process.env.WEBHOOK_RETRY_MAX_DELAY_MS, 900_000),
  batchSize: asNumber(process.env.WEBHOOK_BATCH_SIZE, 25),
  intervalMs: asNumber(process.env.WEBHOOK_INTERVAL_MS, 5_000),
}));

export const configLoads = [
  appConfig,
  databaseConfig,
  platformConfig,
  providerConfig,
  webhookConfig,
];
