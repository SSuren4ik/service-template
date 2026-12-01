import { DomainError } from '@/common/errors/domain.error';

/**
 * Asserts that the caught value is a domain error with the expected contract.
 * Unit tests use this instead of Nest HTTP exception classes: the HTTP status
 * and body are covered by the e2e suites through the global filter.
 */
export function expectDomainError(
  error: unknown,
  expected: { code: string; httpStatus: number; message?: string | RegExp },
): DomainError {
  expect(error).toBeInstanceOf(DomainError);
  const domainError = error as DomainError;

  expect(domainError.code).toBe(expected.code);
  expect(domainError.httpStatus).toBe(expected.httpStatus);
  if (expected.message !== undefined) {
    expect(domainError.message).toMatch(expected.message);
  }

  return domainError;
}
