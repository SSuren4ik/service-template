import { hashRequest } from '@/security/request-hash';

describe('hashRequest', () => {
  it('is independent of object key order', () => {
    expect(hashRequest({ b: 2, a: 1, nested: { y: 2, x: 1 } })).toBe(
      hashRequest({ nested: { x: 1, y: 2 }, a: 1, b: 2 }),
    );
  });

  it('keeps array order significant', () => {
    expect(hashRequest({ items: [1, 2] })).not.toBe(
      hashRequest({ items: [2, 1] }),
    );
  });

  it('drops undefined members like JSON does', () => {
    expect(hashRequest({ a: 1, b: undefined })).toBe(hashRequest({ a: 1 }));
  });

  it('returns a sha-256 hex digest', () => {
    expect(hashRequest({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });

  it('distinguishes different payloads', () => {
    expect(hashRequest({ amount: '100' })).not.toBe(
      hashRequest({ amount: '100.00' }),
    );
  });
});
