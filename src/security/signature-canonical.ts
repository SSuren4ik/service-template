import { createHash } from 'node:crypto';

/** Version announced by `X-Signature-Version`; v1 (no header) is rejected. */
export const SIGNATURE_VERSION = '2';

export interface CanonicalRequest {
  /** HTTP method; the canonical string uses the upper-cased form. */
  method: string;
  /** Request path without the query string. */
  path: string;
  /** Raw query string, with or without a leading `?`. */
  query?: string;
  /** Unix timestamp in seconds, exactly as sent in `X-Timestamp`. */
  timestamp: string;
  /** Exact request bytes; an absent body is treated as empty. */
  rawBody?: Buffer | string;
}

/** SHA-256 of the exact request bytes, lowercase hex (empty body included). */
export function bodySha256(rawBody: Buffer | string = ''): string {
  return createHash('sha256').update(rawBody).digest('hex');
}

/**
 * Sorts query parameters by name; ties (repeated names) are ordered by the
 * whole `name=value` pair so the result is deterministic. Parameters are used
 * exactly as sent: no re-encoding or decoding, so the platform does not have
 * to agree with us on a normalisation table.
 */
export function canonicalQueryString(query = ''): string {
  const pairs = query
    .replace(/^\?/, '')
    .split('&')
    .filter((pair) => pair.length > 0);

  if (pairs.length === 0) return '';

  return pairs
    .map((pair) => {
      const equals = pair.indexOf('=');
      return { name: equals === -1 ? pair : pair.slice(0, equals), pair };
    })
    .sort((left, right) => {
      if (left.name !== right.name) return left.name < right.name ? -1 : 1;
      if (left.pair === right.pair) return 0;
      return left.pair < right.pair ? -1 : 1;
    })
    .map((entry) => entry.pair)
    .join('&');
}

/**
 * Five newline-separated parts: method, path, sorted query, timestamp and the
 * SHA-256 of the body. The body itself never enters the signed string.
 */
export function canonicalRequestString(request: CanonicalRequest): string {
  return [
    request.method.toUpperCase(),
    request.path,
    canonicalQueryString(request.query),
    request.timestamp,
    bodySha256(request.rawBody),
  ].join('\n');
}

/** Splits a raw request URL into the signed path and query. */
export function splitRequestUrl(url: string): { path: string; query: string } {
  const questionMark = url.indexOf('?');
  if (questionMark === -1) return { path: url, query: '' };
  return {
    path: url.slice(0, questionMark),
    query: url.slice(questionMark + 1),
  };
}
