import {
  HTTP_ERROR_LOG_EVENT,
  HTTP_REQUEST_LOG_EVENT,
  httpErrorLogLevel,
  normalizeHttpPath,
  toHttpErrorLog,
  toHttpRequestLog,
} from '@/common/observability/http-log';

const ALLOWED_KEYS = ['msg', 'method', 'path', 'status', 'code', 'duration_ms'];

describe('http-log', () => {
  describe('toHttpRequestLog', () => {
    it('builds an access record from the allow-listed fields only', () => {
      const record = toHttpRequestLog({
        method: 'POST',
        path: '/v1/examples/42/confirm',
        status: 200,
        durationMs: 12.6,
      });

      expect(record).toEqual({
        msg: HTTP_REQUEST_LOG_EVENT,
        method: 'POST',
        path: '/v1/examples/42/confirm',
        status: 200,
        code: null,
        duration_ms: 13,
      });
      expect(Object.keys(record).sort()).toEqual([...ALLOWED_KEYS].sort());
    });

    it('drops the query string and never echoes PII', () => {
      const record = toHttpRequestLog({
        method: 'GET',
        path: '/v1/examples?filter=abc&limit=10',
        status: 200,
        durationMs: 2,
        code: 'EXAMPLE_NOT_FOUND',
      });

      expect(record.path).toBe('/v1/examples');
      expect(record.code).toBe('EXAMPLE_NOT_FOUND');

      const serialized = JSON.stringify(record);
      expect(serialized).not.toContain('000201010212');
      expect(serialized).not.toContain('cust-abc');
    });

    it('normalizes a missing path and a non-finite duration', () => {
      const record = toHttpRequestLog({
        method: 'GET',
        path: undefined as unknown as string,
        status: 200,
        durationMs: Number.NaN,
      });

      expect(record.path).toBe('/');
      expect(record.duration_ms).toBe(0);
    });

    it('treats an empty error code as absent', () => {
      expect(
        toHttpRequestLog({
          method: 'GET',
          path: '/health',
          status: 200,
          durationMs: 1,
          code: '',
        }).code,
      ).toBeNull();
    });
  });

  describe('toHttpErrorLog', () => {
    it('uses the http_error event and keeps only the normalized code', () => {
      const record = toHttpErrorLog({
        method: 'POST',
        path: '/v1/examples/42/confirm',
        status: 503,
        durationMs: 7.4,
        code: 'PROVIDER_UNAVAILABLE',
      });

      expect(record).toEqual({
        msg: HTTP_ERROR_LOG_EVENT,
        method: 'POST',
        path: '/v1/examples/42/confirm',
        status: 503,
        code: 'PROVIDER_UNAVAILABLE',
        duration_ms: 7,
      });
      expect(Object.keys(record).sort()).toEqual([...ALLOWED_KEYS].sort());
    });
  });

  describe('normalizeHttpPath', () => {
    it('keeps the path and strips query and fragment', () => {
      expect(normalizeHttpPath('/v1/examples?limit=1#top')).toBe(
        '/v1/examples',
      );
    });

    it('falls back to / for empty or non-string input', () => {
      expect(normalizeHttpPath('')).toBe('/');
      expect(normalizeHttpPath('?qr=1')).toBe('/');
      expect(normalizeHttpPath(undefined)).toBe('/');
    });

    it('bounds the length of an absurd path', () => {
      const path = `/${'a'.repeat(1000)}`;
      const normalized = normalizeHttpPath(path);

      expect(normalized.length).toBeLessThanOrEqual(257);
      expect(normalized.endsWith('…')).toBe(true);
    });
  });

  describe('httpErrorLogLevel', () => {
    it('sends 5xx to the error stream and 4xx to warnings', () => {
      expect(httpErrorLogLevel(500)).toBe('error');
      expect(httpErrorLogLevel(503)).toBe('error');
      expect(httpErrorLogLevel(404)).toBe('warn');
      expect(httpErrorLogLevel(499)).toBe('warn');
    });
  });
});
