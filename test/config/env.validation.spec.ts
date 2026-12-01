import { validateEnv } from '../../src/config/env.validation';

const validEnv = {
  NODE_ENV: 'development',
  PORT: '3000',
  LOG_LEVEL: 'info',
  SERVICE_NAME: 'service-template',
  DATABASE_URL: 'postgresql://service:secret@localhost:5432/service',
};

describe('validateEnv', () => {
  it('accepts a minimal valid environment', () => {
    expect(() => validateEnv({ ...validEnv })).not.toThrow();
  });

  it('requires the database url', () => {
    const { DATABASE_URL: _ignored, ...withoutDatabase } = validEnv;
    expect(() => validateEnv(withoutDatabase)).toThrow(/DATABASE_URL/);
  });

  it('rejects an unknown port', () => {
    expect(() => validateEnv({ ...validEnv, PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejects an unknown log level', () => {
    expect(() => validateEnv({ ...validEnv, LOG_LEVEL: 'chatty' })).toThrow(
      /LOG_LEVEL/,
    );
  });

  it('requires the platform credentials in production', () => {
    expect(() => validateEnv({ ...validEnv, NODE_ENV: 'production' })).toThrow(
      /PLATFORM_API_KEY/,
    );
    expect(() =>
      validateEnv({
        ...validEnv,
        NODE_ENV: 'production',
        PLATFORM_API_KEY: 'k'.repeat(32),
      }),
    ).toThrow(/PLATFORM_HMAC_SECRET/);
  });

  it('accepts the platform credentials in production', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        NODE_ENV: 'production',
        PLATFORM_API_KEY: 'k'.repeat(32),
        PLATFORM_HMAC_SECRET: 's'.repeat(32),
      }),
    ).not.toThrow();
  });

  it('rejects a short platform secret', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        NODE_ENV: 'production',
        PLATFORM_API_KEY: 'short',
        PLATFORM_HMAC_SECRET: 's'.repeat(32),
      }),
    ).toThrow(/PLATFORM_API_KEY/);
  });

  it('requires the webhook secret together with the webhook url', () => {
    expect(() =>
      validateEnv({ ...validEnv, PLATFORM_WEBHOOK_URL: 'https://example.com' }),
    ).toThrow(/PLATFORM_WEBHOOK_SECRET/);
  });

  it('accepts a webhook url with a secret', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        PLATFORM_WEBHOOK_URL: 'https://example.com/hook',
        PLATFORM_WEBHOOK_SECRET: 's'.repeat(32),
      }),
    ).not.toThrow();
  });
});
