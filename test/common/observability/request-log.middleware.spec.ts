import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import type { AppLogger } from '@/common/logger/app.logger';
import {
  createRequestLogger,
  markHttpErrorLogged,
} from '@/common/observability/request-log.middleware';

interface LoggerStub {
  log: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
}

function loggerStub(): LoggerStub {
  return { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
}

function fakeResponse(statusCode = 200): Response & EventEmitter {
  const response = new EventEmitter() as Response & EventEmitter;
  Object.assign(response, { locals: {}, statusCode });
  return response;
}

function fakeRequest(overrides: Partial<Request> = {}): Request {
  return {
    method: 'GET',
    path: '/v1/examples',
    ...overrides,
  } as Request;
}

function run(
  logger: LoggerStub,
  request: Request,
  response: Response,
): NextFunction {
  const next = jest.fn();
  createRequestLogger(logger as unknown as AppLogger)(request, response, next);
  return next;
}

describe('createRequestLogger', () => {
  it('logs nothing until the response finishes', () => {
    const logger = loggerStub();
    const response = fakeResponse(201);

    const next = run(logger, fakeRequest({ method: 'POST' }), response);

    expect(next).toHaveBeenCalledTimes(1);
    expect(logger.log).not.toHaveBeenCalled();

    response.emit('finish');

    expect(logger.log).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith({
      msg: 'http_request',
      method: 'POST',
      path: '/v1/examples',
      status: 201,
      code: null,
      duration_ms: expect.any(Number),
    });
  });

  it('writes a single line even if finish fires more than once', () => {
    const logger = loggerStub();
    const response = fakeResponse();

    run(logger, fakeRequest(), response);
    response.emit('finish');
    response.emit('finish');

    expect(logger.log).toHaveBeenCalledTimes(1);
  });

  it('never logs the query string, body, headers or customer id', () => {
    const logger = loggerStub();
    const response = fakeResponse(200);
    const request = fakeRequest({
      method: 'POST',
      path: '/v1/examples/quote',
      query: { customer_id: 'cust-abc', qr_payload: '000201' },
      body: { payment_data: '000201010212', amount: '10.00' },
      headers: { authorization: 'Bearer secret-token' },
    } as Partial<Request>);

    run(logger, request, response);
    response.emit('finish');

    const record = logger.log.mock.calls[0][0] as Record<string, unknown>;
    expect(record).toEqual({
      msg: 'http_request',
      method: 'POST',
      path: '/v1/examples/quote',
      status: 200,
      code: null,
      duration_ms: expect.any(Number),
    });

    const serialized = JSON.stringify(record);
    expect(serialized).not.toContain('cust-abc');
    expect(serialized).not.toContain('000201');
    expect(serialized).not.toContain('secret-token');
  });

  it('stays silent when the exception filter already logged the request', () => {
    const logger = loggerStub();
    const response = fakeResponse(404);

    run(logger, fakeRequest(), response);
    markHttpErrorLogged(response);
    response.emit('finish');

    expect(logger.log).not.toHaveBeenCalled();
  });

  it.each(['/health', '/health/version', '/health/ready'])(
    'skips probe traffic: %s',
    (path) => {
      const logger = loggerStub();
      const response = fakeResponse();

      run(logger, fakeRequest({ path }), response);
      response.emit('finish');

      expect(logger.log).not.toHaveBeenCalled();
    },
  );

  it('still logs a business path that merely starts with health', () => {
    const logger = loggerStub();
    const response = fakeResponse();

    run(logger, fakeRequest({ path: '/healthz-report' }), response);
    response.emit('finish');

    expect(logger.log).toHaveBeenCalledTimes(1);
  });
});
