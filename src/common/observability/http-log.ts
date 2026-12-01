/**
 * PII-safe shapes for the HTTP access and error logs (026).
 *
 * Both events are built by pure functions from an explicit allow-list of
 * fields: `method`, `path`, `status`, `code` and `duration_ms`. Request and
 * response bodies, query strings, headers, request payloads and provider messages
 * are structurally impossible to log because they are not part of the input
 * contract, so a caller cannot leak them even by accident.
 */

export const HTTP_REQUEST_LOG_EVENT = 'http_request';
export const HTTP_ERROR_LOG_EVENT = 'http_error';

/** Everything the HTTP log is allowed to know about a request. */
export interface HttpLogInput {
  method: string;
  /** Raw request path; anything after `?` or `#` is dropped. */
  path: string;
  status: number;
  durationMs: number;
  /** Normalized error code (`NOT_FOUND`, `INTERNAL_ERROR`, ...). */
  code?: string | null;
}

export interface HttpLogRecord {
  msg: typeof HTTP_REQUEST_LOG_EVENT | typeof HTTP_ERROR_LOG_EVENT;
  method: string;
  path: string;
  status: number;
  code: string | null;
  duration_ms: number;
}

const FALLBACK_PATH = '/';
const MAX_PATH_LENGTH = 256;

/**
 * Keeps only the path part and bounds its length: query strings may carry
 * personal data and must never reach a log line.
 */
export function normalizeHttpPath(path: unknown): string {
  if (typeof path !== 'string') return FALLBACK_PATH;

  const withoutQuery = path.split('?')[0].split('#')[0];
  if (withoutQuery.length === 0) return FALLBACK_PATH;

  return withoutQuery.length > MAX_PATH_LENGTH
    ? `${withoutQuery.slice(0, MAX_PATH_LENGTH)}…`
    : withoutQuery;
}

function toRecord(
  msg: HttpLogRecord['msg'],
  input: HttpLogInput,
): HttpLogRecord {
  return {
    msg,
    method: typeof input.method === 'string' ? input.method : 'UNKNOWN',
    path: normalizeHttpPath(input.path),
    status: input.status,
    code:
      typeof input.code === 'string' && input.code.length > 0
        ? input.code
        : null,
    duration_ms:
      Number.isFinite(input.durationMs) && input.durationMs > 0
        ? Math.round(input.durationMs)
        : 0,
  };
}

/** Access log of a finished request; `code` stays `null` for 2xx/3xx. */
export function toHttpRequestLog(input: HttpLogInput): HttpLogRecord {
  return toRecord(HTTP_REQUEST_LOG_EVENT, input);
}

/**
 * Error log of a request that ended through the exception filter. The
 * exception message is deliberately not an input: provider text and request
 * payloads may echo personal data.
 */
export function toHttpErrorLog(input: HttpLogInput): HttpLogRecord {
  return toRecord(HTTP_ERROR_LOG_EVENT, input);
}

/** 5xx go to the error stream, 4xx stay warnings. */
export function httpErrorLogLevel(status: number): 'warn' | 'error' {
  return status >= 500 ? 'error' : 'warn';
}
