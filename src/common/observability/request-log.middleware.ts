import { performance } from 'node:perf_hooks';
import type { NextFunction, Request, Response } from 'express';
import type { AppLogger } from '../logger/app.logger';
import { toHttpRequestLog } from './http-log';

/**
 * `res.locals` flag set by `DomainExceptionFilter` when it has already written
 * an `http_error` line for this response, so the access log stays silent and
 * a failed request is not logged twice.
 */
const HTTP_ERROR_LOGGED_LOCAL = 'httpErrorLogged';

/**
 * Probe traffic is deliberately kept out of the access log: container health
 * checks would otherwise dominate the log volume without adding information.
 */
const SKIPPED_PATH_PREFIXES = ['/health'];

export type RequestLogger = (
  request: Request,
  response: Response,
  next: NextFunction,
) => void;

export function markHttpErrorLogged(response: Response): void {
  response.locals.httpErrorLogged = true;
}

export function wasHttpErrorLogged(response: Response): boolean {
  return response.locals?.[HTTP_ERROR_LOGGED_LOCAL] === true;
}

function isSkippedPath(path: unknown): boolean {
  if (typeof path !== 'string') return false;
  return SKIPPED_PATH_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

/**
 * Access log of successful responses (026). It is a plain Express middleware,
 * not an interceptor, so it also covers responses produced outside controllers
 * (guards, the exception filter) and sees the final status.
 *
 * Only the allow-listed `HttpLogInput` fields are read: no body, query,
 * headers, request bodies or personal ids can end up in the record.
 */
export function createRequestLogger(logger: AppLogger): RequestLogger {
  return (request, response, next) => {
    const startedAt = performance.now();

    response.once('finish', () => {
      if (isSkippedPath(request.path)) return;
      if (wasHttpErrorLogged(response)) return;

      logger.log(
        toHttpRequestLog({
          method: request.method,
          path: request.path,
          status: response.statusCode,
          durationMs: performance.now() - startedAt,
        }),
      );
    });

    next();
  };
}
