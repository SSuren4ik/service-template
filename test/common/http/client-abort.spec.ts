import { EventEmitter } from 'node:events';
import type { Response } from 'express';
import {
  ABORTED,
  abortedError,
  assertNotAborted,
  clientAbortSignal,
} from '@/common/http/client-abort';
import { expectDomainError } from '../../support/domain-errors';

/** Minimal `Response` stand-in: only the `close` event and `writableFinished`. */
function responseStub(writableFinished: boolean): Response & EventEmitter {
  const response = new EventEmitter() as unknown as Response & EventEmitter;
  Object.defineProperty(response, 'writableFinished', {
    value: writableFinished,
    writable: true,
  });
  return response;
}

describe('clientAbortSignal', () => {
  it('aborts when the connection closes before the response is finished', () => {
    const response = responseStub(false);
    const signal = clientAbortSignal(response);

    expect(signal.aborted).toBe(false);

    response.emit('close');

    expect(signal.aborted).toBe(true);
  });

  it('ignores the close event of a normally finished response', () => {
    const response = responseStub(true);
    const signal = clientAbortSignal(response);

    response.emit('close');

    expect(signal.aborted).toBe(false);
  });
});

describe('assertNotAborted', () => {
  it('does nothing for a missing or live signal', () => {
    expect(() => assertNotAborted(undefined)).not.toThrow();

    const controller = new AbortController();
    expect(() => assertNotAborted(controller.signal)).not.toThrow();
  });

  it('throws the normalized ABORTED domain error for an aborted signal', () => {
    const controller = new AbortController();
    controller.abort();

    let caught: unknown;
    try {
      assertNotAborted(controller.signal);
      fail('expected assertNotAborted to throw');
    } catch (error) {
      caught = error;
    }

    expectDomainError(caught, { code: ABORTED, httpStatus: 499 });
  });

  it('builds the same error as the transport uses for a cancelled request', () => {
    expect(abortedError()).toMatchObject({
      name: 'DomainError',
      code: 'ABORTED',
      httpStatus: 499,
    });
  });
});
