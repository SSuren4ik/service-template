import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

export const LOG_LEVELS = [
  'verbose',
  'debug',
  'info',
  'log',
  'warn',
  'error',
  'fatal',
] as const;

export type LogLevelName = (typeof LOG_LEVELS)[number];

export const NODE_ENVS = ['development', 'test', 'production'] as const;

export type NodeEnvName = (typeof NODE_ENVS)[number];

function isSet(value: string | undefined): boolean {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Platform credentials are mandatory in production. In development they may
 * stay empty, but the facade then rejects every signed request (fail closed)
 * instead of accepting unauthenticated traffic.
 *
 * The value is validated whenever it is present: a short secret is a
 * misconfiguration, not a development convenience.
 */
function credentialRequired(
  env: EnvironmentVariables,
  value: string | undefined,
): boolean {
  return value !== undefined || env.NODE_ENV === 'production';
}

/**
 * Every environment variable the service reads. Validation runs before the
 * application starts: a missing or malformed value is a startup error, not a
 * runtime surprise on the first request.
 */
export class EnvironmentVariables {
  @IsIn(NODE_ENVS)
  @IsOptional()
  NODE_ENV: NodeEnvName = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT = 3000;

  @IsIn(LOG_LEVELS)
  @IsOptional()
  LOG_LEVEL: LogLevelName = 'info';

  /** Service name shown in the OpenAPI title and in the health response. */
  @IsString()
  @IsNotEmpty()
  SERVICE_NAME = 'service';

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  /** API key expected in `X-Api-Key` for every platform request. */
  @ValidateIf((env: EnvironmentVariables, value: string | undefined) =>
    credentialRequired(env, value),
  )
  @IsString()
  @MinLength(16)
  PLATFORM_API_KEY?: string;

  /** HMAC-SHA256 secret for `X-Signature`. */
  @ValidateIf((env: EnvironmentVariables, value: string | undefined) =>
    credentialRequired(env, value),
  )
  @IsString()
  @MinLength(16)
  PLATFORM_HMAC_SECRET?: string;

  /** Allowed clock skew for `X-Timestamp`, seconds. Default: 300. */
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(900)
  @IsOptional()
  PLATFORM_HMAC_WINDOW_SECONDS?: number;

  /** How long a stored idempotent response is served, hours. Default: 24. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(168)
  @IsOptional()
  IDEMPOTENCY_TTL_HOURS?: number;

  @IsString()
  @IsOptional()
  PROVIDER_BASE_URL?: string;

  @IsString()
  @IsOptional()
  PROVIDER_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  PROVIDER_CLIENT_SECRET?: string;

  /** Provider request timeout, milliseconds. Default: 10000. */
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(120_000)
  @IsOptional()
  PROVIDER_TIMEOUT_MS?: number;

  /** Retries of an idempotent provider call. Default: 2. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  @IsOptional()
  PROVIDER_MAX_RETRIES?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60_000)
  @IsOptional()
  PROVIDER_RETRY_BASE_DELAY_MS?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(600_000)
  @IsOptional()
  PROVIDER_RETRY_MAX_DELAY_MS?: number;

  /** Size of the provider HTTP connection pool. Default: 20. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  @IsOptional()
  PROVIDER_CONNECTIONS?: number;

  /** Enables the outbound webhook dispatcher. Default: true. */
  @IsIn(['true', 'false'])
  @IsOptional()
  WEBHOOKS_ENABLED?: string;

  /** Platform webhook receiver; without it nothing is sent. */
  @ValidateIf((env: EnvironmentVariables) => isSet(env.PLATFORM_WEBHOOK_URL))
  @IsUrl({ require_tld: false })
  PLATFORM_WEBHOOK_URL?: string;

  /** HMAC-SHA256 secret for outgoing webhooks; required with a URL. */
  @ValidateIf((env: EnvironmentVariables) => isSet(env.PLATFORM_WEBHOOK_URL))
  @IsString()
  @MinLength(16)
  PLATFORM_WEBHOOK_SECRET?: string;

  /** Per-attempt webhook timeout, milliseconds. Default: 5000. */
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(60_000)
  @IsOptional()
  WEBHOOK_TIMEOUT_MS?: number;

  /** Delivery attempts before an event is dead-lettered. Default: 8. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  @IsOptional()
  WEBHOOK_MAX_ATTEMPTS?: number;

  /** First retry delay, milliseconds. Default: 1000. */
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(600_000)
  @IsOptional()
  WEBHOOK_RETRY_BASE_DELAY_MS?: number;

  /** Backoff ceiling, milliseconds. Default: 900000. */
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(86_400_000)
  @IsOptional()
  WEBHOOK_RETRY_MAX_DELAY_MS?: number;

  /** Events picked per dispatch cycle. Default: 25. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  WEBHOOK_BATCH_SIZE?: number;

  /** Delay between dispatch cycles, milliseconds. Default: 5000. */
  @Type(() => Number)
  @IsInt()
  @Min(1_000)
  @Max(3_600_000)
  @IsOptional()
  WEBHOOK_INTERVAL_MS?: number;
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, {
    skipMissingProperties: false,
    whitelist: true,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .filter(Boolean)
      .join('; ');
    throw new Error(`Config validation failed: ${messages}`);
  }

  return validated;
}
