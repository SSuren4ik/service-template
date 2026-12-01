import { performance } from 'node:perf_hooks';
import type { NextFunction, Request, Response } from 'express';

/**
 * Records when the request reached the application so that
 * `DomainExceptionFilter` can log a duration for failures raised before or
 * outside the controllers (guards, body parsing, unexpected errors).
 *
 * Only a monotonic timestamp is stored in `res.locals`; nothing about the
 * request itself is captured.
 */
export function requestTiming(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.locals.requestStartedAt = performance.now();
  next();
}
