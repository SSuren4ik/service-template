import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError } from '@/common/errors/domain.error';
import { DomainExceptionFilter } from '@/common/filters/domain-exception.filter';
import type { AppLogger } from '@/common/logger/app.logger';

interface LoggerStub {
  warn: jest.Mock;
  error: jest.Mock;
}

function loggerStub(): LoggerStub {
  return { warn: jest.fn(), error: jest.fn() };
}

function hostFor(
  request: Partial<Request> = {},
  response: Partial<Response> = {},
): {
  host: ArgumentsHost;
  status: jest.Mock;
  json: jest.Mock;
  locals: Record<string, unknown>;
} {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const locals: Record<string, unknown> = {
    requestStartedAt: performance.now() - 12,
  };

  const resolvedRequest = {
    method: 'POST',
    path: '/v1/examples/42/confirm',
    ...request,
  } as Request;

  const resolvedResponse = {
    locals,
    headersSent: false,
    status,
    ...response,
  } as unknown as Response;

  const host = {
    switchToHttp: () => ({
      getRequest: () => resolvedRequest,
      getResponse: () => resolvedResponse,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json, locals };
}

function filterWith(logger: LoggerStub): ExceptionFilter {
  return new DomainExceptionFilter(logger as unknown as AppLogger);
}

describe('DomainExceptionFilter', () => {
  it('maps a DomainError to its HTTP status and { code, message } body', () => {
    const logger = loggerStub();
    const { host, status, json } = hostFor();

    filterWith(logger).catch(
      new DomainError({
        code: 'EXAMPLE_NOT_FOUND',
        httpStatus: 404,
        message: 'Example not found',
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      code: 'EXAMPLE_NOT_FOUND',
      message: 'Example not found',
    });
  });

  it('keeps non-sensitive details in the body (PROVIDER_BUSY reason)', () => {
    const logger = loggerStub();
    const { host, status, json } = hostFor();

    filterWith(logger).catch(
      new DomainError({
        code: 'PROVIDER_BUSY',
        httpStatus: 503,
        message: 'Provider is busy; retry the request later',
        details: { reason: 'queue_full' },
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith({
      reason: 'queue_full',
      code: 'PROVIDER_BUSY',
      message: 'Provider is busy; retry the request later',
    });
  });

  it('passes an HttpException through unchanged', () => {
    const logger = loggerStub();
    const { host, status, json } = hostFor();

    filterWith(logger).catch(
      new ConflictException({ code: 'EXTERNAL_ID_ALREADY_USED', message: 'x' }),
      host,
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      code: 'EXTERNAL_ID_ALREADY_USED',
      message: 'x',
    });
  });

  it('wraps a string HttpException like the framework default', () => {
    const logger = loggerStub();
    const { host, status, json } = hostFor();

    filterWith(logger).catch(new NotFoundException(), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      message: 'Not Found',
    });
  });

  it('keeps the framework status for body-parser http-errors', () => {
    const logger = loggerStub();
    const { host, status, json } = hostFor();

    const parseError = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      statusCode: 400,
      expose: true,
    });
    filterWith(logger).catch(parseError, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      message: 'Unexpected token',
    });
  });

  it('answers 500 for an unknown error and never leaks its text', () => {
    const logger = loggerStub();
    const { host, status, json } = hostFor();

    filterWith(logger).catch(
      new Error('qr payload and customer_id must not leak'),
      host,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
    });
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(
      'must not leak',
    );
  });

  it('logs only method, path, status, code and duration_ms', () => {
    const logger = loggerStub();
    const { host } = hostFor();

    filterWith(logger).catch(
      new DomainError({
        code: 'DEPENDENCY_NOT_READY',
        httpStatus: 503,
        message: 'Dependency is not ready a1b2c3d4e5f6',
      }),
      host,
    );

    expect(logger.error).toHaveBeenCalledTimes(1);
    const record = logger.error.mock.calls[0][0] as Record<string, unknown>;

    expect(record).toEqual({
      msg: 'http_error',
      method: 'POST',
      path: '/v1/examples/42/confirm',
      status: 503,
      code: 'DEPENDENCY_NOT_READY',
      duration_ms: expect.any(Number),
    });
    expect(JSON.stringify(record)).not.toContain('a1b2c3d4e5f6');
  });

  it('logs a 4xx as a warning with the domain code', () => {
    const logger = loggerStub();
    const { host } = hostFor({ method: 'GET', path: '/v1/examples/999' });

    filterWith(logger).catch(
      new DomainError({
        code: 'EXAMPLE_NOT_FOUND',
        httpStatus: 404,
        message: 'Example not found',
      }),
      host,
    );

    expect(logger.warn).toHaveBeenCalledWith({
      msg: 'http_error',
      method: 'GET',
      path: '/v1/examples/999',
      status: 404,
      code: 'EXAMPLE_NOT_FOUND',
      duration_ms: expect.any(Number),
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('does not write a body when headers were already sent', () => {
    const logger = loggerStub();
    const { host, status } = hostFor({}, { headersSent: true } as never);

    filterWith(logger).catch(
      new DomainError({
        code: 'EXAMPLE_NOT_FOUND',
        httpStatus: 404,
        message: 'Example not found',
      }),
      host,
    );

    expect(status).not.toHaveBeenCalled();
  });

  it('marks the response so the access log does not duplicate the error', () => {
    const logger = loggerStub();
    const { host, locals } = hostFor();

    filterWith(logger).catch(
      new DomainError({
        code: 'EXAMPLE_NOT_FOUND',
        httpStatus: 404,
        message: 'Example not found',
      }),
      host,
    );

    expect(locals.httpErrorLogged).toBe(true);
  });
});
