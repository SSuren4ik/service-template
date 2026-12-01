import type { ConfigService } from '@nestjs/config';
import { AppLogger, parseLogLevel } from '@/common/logger/app.logger';

function createLogger(level: string): AppLogger {
  const config = {
    get: (key: string) => (key === 'app.logLevel' ? level : undefined),
  } as unknown as ConfigService;

  return new AppLogger(config);
}

describe('AppLogger', () => {
  let stdout: jest.SpyInstance;
  let stderr: jest.SpyInstance;

  beforeEach(() => {
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    stdout.mockRestore();
    stderr.mockRestore();
  });

  it('writes a single JSON line to stdout', () => {
    const logger = createLogger('info');

    logger.log({ msg: 'server_listening', port: 3000 });

    expect(stdout).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(stdout.mock.calls[0][0]));
    expect(payload).toMatchObject({
      level: 'info',
      msg: 'server_listening',
      port: 3000,
    });
    expect(typeof payload.ts).toBe('string');
  });

  it('redacts secrets, QR payloads and PII from context', () => {
    const logger = createLogger('info');

    logger.log({
      msg: 'quote_received',
      apiKey: 'api-key-value',
      clientSecret: 'super-secret',
      authorization: 'Bearer token',
      qr_payload: '000201...',
      customer_id: 'abc123',
      nested: {
        payment_data: 'raw-qr',
        phone: '+15551234567',
        safe: 'visible',
      },
    });

    const raw = String(stdout.mock.calls[0][0]);
    expect(raw).not.toContain('api-key-value');
    expect(raw).not.toContain('super-secret');
    expect(raw).not.toContain('Bearer token');
    expect(raw).not.toContain('000201');
    expect(raw).not.toContain('raw-qr');
    expect(raw).not.toContain('+15551234567');

    const payload = JSON.parse(raw);
    expect(payload.apiKey).toBe('[REDACTED]');
    expect(payload.clientSecret).toBe('[REDACTED]');
    expect(payload.authorization).toBe('[REDACTED]');
    expect(payload.qr_payload).toBe('[REDACTED]');
    expect(payload.customer_id).toBe('[REDACTED]');
    expect(payload.nested).toEqual({
      payment_data: '[REDACTED]',
      phone: '[REDACTED]',
      safe: 'visible',
    });
  });

  it('writes errors to stderr', () => {
    const logger = createLogger('info');

    logger.error('boom');

    expect(stderr).toHaveBeenCalledTimes(1);
    expect(stdout).not.toHaveBeenCalled();
  });

  it('drops messages below the configured level', () => {
    const logger = createLogger('warn');

    logger.log('hidden');
    logger.debug('hidden');
    logger.warn('shown');

    expect(stdout).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(stdout.mock.calls[0][0]))).toMatchObject({
      level: 'warn',
      msg: 'shown',
    });
  });

  it('handles circular context without throwing', () => {
    const logger = createLogger('info');
    const context: Record<string, unknown> = { msg: 'circular' };
    context.self = context;

    expect(() => logger.log(context)).not.toThrow();
    const payload = JSON.parse(String(stdout.mock.calls[0][0]));
    expect(payload.self.self).toBe('[CIRCULAR]');
  });
});

describe('parseLogLevel', () => {
  it('maps info to the Nest log level', () => {
    expect(parseLogLevel('info')).toBe('log');
  });

  it('falls back to log for unknown values', () => {
    expect(parseLogLevel('loud')).toBe('log');
    expect(parseLogLevel(undefined)).toBe('log');
  });
});
