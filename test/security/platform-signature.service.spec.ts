import { createHash, createHmac } from 'node:crypto';
import {
  PlatformSignatureService,
  type SignatureInput,
} from '@/security/platform-signature.service';
import {
  bodySha256,
  canonicalQueryString,
  canonicalRequestString,
  SIGNATURE_VERSION,
  splitRequestUrl,
} from '@/security/signature-canonical';

const API_KEY = 'platform-api-key-1234';
const SECRET = 'test-secret';
/** 2023-11-14T22:13:20Z */
const NOW_MS = 1_700_000_000_000;
const NOW = '1700000000';
const BODY = '{"hello":"world"}';
const METHOD = 'POST';
const PATH = '/v1/examples/quote';

function createService(
  overrides: Partial<{
    apiKey: string;
    hmacSecret: string;
    hmacWindowSeconds: number;
    idempotencyTtlHours: number;
  }> = {},
): PlatformSignatureService {
  return new PlatformSignatureService({
    apiKey: API_KEY,
    hmacSecret: SECRET,
    hmacWindowSeconds: 300,
    idempotencyTtlHours: 24,
    ...overrides,
  });
}

/** Reference implementation of the v2 algorithm, independent of src/. */
function expectedSignature(
  method: string,
  path: string,
  query: string,
  timestamp: string,
  rawBody: string,
): string {
  const canonical = [
    method.toUpperCase(),
    path,
    query,
    timestamp,
    createHash('sha256').update(rawBody).digest('hex'),
  ].join('\n');

  return createHmac('sha256', SECRET).update(canonical).digest('hex');
}

function signed(
  overrides: Partial<SignatureInput> = {},
  timestamp = NOW,
  body = BODY,
): SignatureInput {
  return {
    signatureVersion: SIGNATURE_VERSION,
    apiKey: API_KEY,
    timestamp,
    method: METHOD,
    path: PATH,
    query: '',
    signature: expectedSignature(METHOD, PATH, '', timestamp, body),
    rawBody: body,
    ...overrides,
  };
}

describe('signature-canonical', () => {
  it('joins exactly five parts with newlines: method, path, query, timestamp, body hash', () => {
    expect(
      canonicalRequestString({
        method: 'post',
        path: '/v1/examples/quote',
        query: '',
        timestamp: NOW,
        rawBody: BODY,
      }),
    ).toBe(
      'POST\n/v1/examples/quote\n\n1700000000\n' +
        '93a23971a914e5eacbf0a8d25154cda309c3c1c72fbb9914d47c60f3cb681588',
    );
  });

  it('hashes an empty body to the SHA-256 of the empty string', () => {
    expect(bodySha256('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(bodySha256()).toBe(bodySha256(''));
  });

  it('sorts query parameters by name, independent of their order', () => {
    const canonical = canonicalRequestString({
      method: 'GET',
      path: '/v1/examples',
      query: 'b=2&a=1&limit=10',
      timestamp: NOW,
      rawBody: '',
    });

    expect(canonical).toContain('\na=1&b=2&limit=10\n');
    expect(
      canonicalRequestString({
        method: 'GET',
        path: '/v1/examples',
        query: '?limit=10&a=1&b=2',
        timestamp: NOW,
        rawBody: '',
      }),
    ).toBe(canonical);
  });

  it('keeps repeated parameter names deterministic', () => {
    expect(canonicalQueryString('id=2&id=1')).toBe('id=1&id=2');
    expect(canonicalQueryString('id=1&id=2')).toBe('id=1&id=2');
  });

  it('splits the raw URL into path and query', () => {
    expect(splitRequestUrl('/v1/examples?limit=10&offset=0')).toEqual({
      path: '/v1/examples',
      query: 'limit=10&offset=0',
    });
    expect(splitRequestUrl('/v1/examples/42')).toEqual({
      path: '/v1/examples/42',
      query: '',
    });
  });
});

describe('PlatformSignatureService', () => {
  describe('sign', () => {
    it('matches the documented v2 HMAC test vector', () => {
      expect(
        createService().sign({
          method: METHOD,
          path: PATH,
          query: '',
          timestamp: NOW,
          rawBody: BODY,
        }),
      ).toBe(
        '23f2703e319a02dfd19427d36ca37ab967df17e64a96d4255c4877d1bf9c4c63',
      );
    });

    it('signs an operation without a body (confirm from the URL)', () => {
      expect(
        createService().sign({
          method: 'POST',
          path: '/v1/examples/42/confirm',
          timestamp: NOW,
        }),
      ).toBe(expectedSignature('POST', '/v1/examples/42/confirm', '', NOW, ''));
    });

    it('does not grow with the body: the signature always stays 64 hex chars', () => {
      const service = createService();
      const largeBody = 'x'.repeat(1_000_000);

      expect(
        service.sign({
          method: METHOD,
          path: '/v1/examples/quote',
          timestamp: NOW,
          rawBody: largeBody,
        }),
      ).toMatch(/^[0-9a-f]{64}$/);
    });

    it('produces the same signature for the same query in another order', () => {
      const service = createService();

      expect(
        service.sign({
          method: 'GET',
          path: '/v1/examples',
          query: 'b=2&a=1&limit=10',
          timestamp: NOW,
        }),
      ).toBe(
        service.sign({
          method: 'GET',
          path: '/v1/examples',
          query: 'limit=10&a=1&b=2',
          timestamp: NOW,
        }),
      );
    });

    it('throws when the secret is not configured', () => {
      expect(() =>
        createService({ hmacSecret: '' }).sign({
          method: METHOD,
          path: PATH,
          timestamp: NOW,
          rawBody: BODY,
        }),
      ).toThrow(/not configured/);
    });
  });

  describe('check', () => {
    it('accepts a correctly signed v2 request', () => {
      expect(createService().check(signed(), NOW_MS)).toEqual({ ok: true });
    });

    it('accepts a Buffer body', () => {
      const service = createService();
      const rawBody = Buffer.from(BODY, 'utf8');

      expect(
        service.check(
          {
            ...signed({ rawBody }),
            signature: service.sign({
              method: METHOD,
              path: PATH,
              timestamp: NOW,
              rawBody: rawBody,
            }),
          },
          NOW_MS,
        ),
      ).toEqual({ ok: true });
    });

    it('accepts a signed GET with query parameters', () => {
      const service = createService();
      const timestamp = NOW;

      expect(
        service.check(
          {
            signatureVersion: '2',
            apiKey: API_KEY,
            timestamp,
            method: 'GET',
            path: '/v1/examples',
            query: 'limit=10&status=processing',
            signature: expectedSignature(
              'GET',
              '/v1/examples',
              'limit=10&status=processing',
              timestamp,
              '',
            ),
            rawBody: '',
          },
          NOW_MS,
        ),
      ).toEqual({ ok: true });
    });

    it('rejects a request without the version header (v1 is gone)', () => {
      expect(
        createService().check(signed({ signatureVersion: undefined }), NOW_MS),
      ).toEqual({ ok: false, reason: 'missing_signature_version' });
    });

    it('rejects an unknown signature version', () => {
      expect(
        createService().check(signed({ signatureVersion: '1' }), NOW_MS),
      ).toEqual({
        ok: false,
        reason: 'unsupported_signature_version',
      });
    });

    it('fails closed when credentials are not configured', () => {
      const service = createService({ apiKey: '', hmacSecret: '' });

      expect(service.configured).toBe(false);
      expect(service.check(signed(), NOW_MS)).toEqual({
        ok: false,
        reason: 'not_configured',
      });
    });

    it('rejects a missing or wrong API key', () => {
      const service = createService();

      expect(service.check(signed({ apiKey: undefined }), NOW_MS)).toEqual({
        ok: false,
        reason: 'missing_api_key',
      });
      expect(service.check(signed({ apiKey: 'another-key' }), NOW_MS)).toEqual({
        ok: false,
        reason: 'invalid_api_key',
      });
    });

    it('rejects a missing or malformed timestamp', () => {
      const service = createService();

      expect(service.check(signed({ timestamp: undefined }), NOW_MS)).toEqual({
        ok: false,
        reason: 'missing_timestamp',
      });
      expect(service.check(signed({ timestamp: 'yesterday' }), NOW_MS)).toEqual(
        {
          ok: false,
          reason: 'invalid_timestamp',
        },
      );
      expect(service.check(signed({ timestamp: '17.5' }), NOW_MS)).toEqual({
        ok: false,
        reason: 'invalid_timestamp',
      });
    });

    it('rejects timestamps outside the five-minute window', () => {
      const service = createService();

      expect(service.check(signed({}, '1699999699'), NOW_MS)).toEqual({
        ok: false,
        reason: 'stale_timestamp',
      });
      expect(service.check(signed({}, '1700000301'), NOW_MS)).toEqual({
        ok: false,
        reason: 'stale_timestamp',
      });
      // The boundary itself is still accepted.
      expect(service.check(signed({}, '1699999700'), NOW_MS)).toEqual({
        ok: true,
      });
    });

    it('rejects a missing or malformed signature', () => {
      const service = createService();

      expect(service.check(signed({ signature: undefined }), NOW_MS)).toEqual({
        ok: false,
        reason: 'missing_signature',
      });
      expect(service.check(signed({ signature: 'not-hex' }), NOW_MS)).toEqual({
        ok: false,
        reason: 'invalid_signature',
      });
    });

    it('is bound to the operation: another method or path does not fit', () => {
      const service = createService();
      const signature = expectedSignature(METHOD, PATH, '', NOW, BODY);

      expect(
        service.check(signed({ signature, method: 'PUT' }), NOW_MS),
      ).toEqual({ ok: false, reason: 'invalid_signature' });
      expect(
        service.check(
          signed({ signature, path: '/v1/examples/43/confirm' }),
          NOW_MS,
        ),
      ).toEqual({ ok: false, reason: 'invalid_signature' });
    });

    it('rejects a changed query string', () => {
      const service = createService();
      const timestamp = NOW;
      const signature = expectedSignature(
        'GET',
        '/v1/examples',
        'a=1',
        timestamp,
        '',
      );

      expect(
        service.check(
          {
            signatureVersion: '2',
            apiKey: API_KEY,
            timestamp,
            method: 'GET',
            path: '/v1/examples',
            query: 'a=2',
            signature,
            rawBody: '',
          },
          NOW_MS,
        ),
      ).toEqual({ ok: false, reason: 'invalid_signature' });
    });

    it('rejects a changed timestamp', () => {
      const service = createService();
      const signature = expectedSignature(METHOD, PATH, '', NOW, BODY);

      expect(
        service.check(signed({ signature }, '1700000001'), NOW_MS),
      ).toEqual({ ok: false, reason: 'invalid_signature' });
    });

    it('rejects a body that does not match the signature', () => {
      expect(
        createService().check(
          signed({ rawBody: '{"hello":"tampered"}' }),
          NOW_MS,
        ),
      ).toEqual({ ok: false, reason: 'invalid_signature' });
    });

    it('rejects a signature made with another secret', () => {
      const service = createService();

      expect(
        service.check(
          signed({
            signature: createHmac('sha256', 'other')
              .update(
                canonicalRequestString({
                  method: METHOD,
                  path: PATH,
                  timestamp: NOW,
                  rawBody: BODY,
                }),
              )
              .digest('hex'),
          }),
          NOW_MS,
        ),
      ).toEqual({ ok: false, reason: 'invalid_signature' });
    });
  });
});
