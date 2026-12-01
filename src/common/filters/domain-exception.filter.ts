import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import { performance } from 'node:perf_hooks';
import type { Request, Response } from 'express';
import { AppLogger } from '../logger/app.logger';
import { DomainError } from '../errors/domain.error';
import { httpErrorLogLevel, toHttpErrorLog } from '../observability/http-log';
import { markHttpErrorLogged } from '../observability/request-log.middleware';

interface HttpErrorLike {
  statusCode?: unknown;
  status?: unknown;
  message?: unknown;
  expose?: unknown;
  code?: unknown;
}

/**
 * Global exception filter (Ф1): maps `DomainError` to `{ code, message }` and
 * its declared HTTP status, lets `HttpException` (guards, validation, the
 * inbound webhook's 404) pass through exactly as NestJS would answer it, and
 * keeps the framework default for body-parser `http-errors`.
 *
 * Logging is intentionally minimal and PII-safe: only `method`, `path`,
 * `status`, `code` and `duration_ms` are written. The exception message,
 * request body, query, headers and response are never logged: provider text and
 * the provider payload may echo personal data.
 */
@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const duration = this.durationOf(response);

    // The access-log middleware must not add a second line for this response.
    markHttpErrorLogged(response);

    if (exception instanceof DomainError) {
      const status = exception.httpStatus;
      const body = {
        ...exception.details,
        code: exception.code,
        message: exception.message,
      };
      this.log(status, exception.code, request, duration);
      this.reply(response, status, body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const body =
        typeof raw === 'string' ? { statusCode: status, message: raw } : raw;
      this.log(status, this.codeOf(raw), request, duration);
      this.reply(response, status, body);
      return;
    }

    // `http-errors` (body-parser's malformed JSON, for example) carries a
    // status; NestJS answers it verbatim, so keep that contract instead of
    // turning a client error into a 500.
    const httpError = this.asHttpError(exception);
    if (httpError) {
      this.log(httpError.status, httpError.code, request, duration);
      this.reply(response, httpError.status, httpError.body);
      return;
    }

    this.log(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'INTERNAL_ERROR',
      request,
      duration,
    );
    this.reply(response, HttpStatus.INTERNAL_SERVER_ERROR, {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    });
  }

  private asHttpError(
    exception: unknown,
  ): { status: number; code: string | null; body: unknown } | null {
    if (typeof exception !== 'object' || exception === null) return null;

    const error = exception as HttpErrorLike;
    const status =
      typeof error.statusCode === 'number'
        ? error.statusCode
        : typeof error.status === 'number'
          ? error.status
          : null;

    if (status === null || status < 400 || status > 599) return null;

    const message =
      error.expose === false
        ? (STATUS_CODES[status] ?? 'Error')
        : typeof error.message === 'string'
          ? error.message
          : (STATUS_CODES[status] ?? 'Error');

    return {
      status,
      code: typeof error.code === 'string' ? error.code : null,
      body: { statusCode: status, message },
    };
  }

  private codeOf(raw: string | object): string | null {
    if (typeof raw !== 'object' || raw === null) return null;
    const code = (raw as Record<string, unknown>).code;
    return typeof code === 'string' ? code : null;
  }

  private durationOf(response: Response): number {
    const startedAt = response.locals?.requestStartedAt;
    if (typeof startedAt !== 'number') return 0;
    return Math.round(performance.now() - startedAt);
  }

  private log(
    status: number,
    code: string | null,
    request: Request,
    duration: number,
  ): void {
    const record = toHttpErrorLog({
      method: request.method,
      path: request.path,
      status,
      code,
      durationMs: duration,
    });

    if (httpErrorLogLevel(status) === 'error') {
      this.logger.error(record);
      return;
    }

    this.logger.warn(record);
  }

  private reply(response: Response, status: number, body: unknown): void {
    if (response.headersSent) return;
    response.status(status).json(body);
  }
}
