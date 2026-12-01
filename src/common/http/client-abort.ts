import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import { DomainError } from '../errors/domain.error';

/**
 * Normalized code for work that was stopped because the HTTP client went away.
 * It never reaches a live caller: the connection is already closed.
 */
export const ABORTED = 'ABORTED';

/**
 * Signal that fires when the HTTP client disconnects before the response is
 * finished. A normally finished response also emits `close` (keep-alive), so
 * the event is ignored once `writableFinished` is set.
 */
export function clientAbortSignal(response: Response): AbortSignal {
  const controller = new AbortController();
  response.once('close', () => {
    if (response.writableFinished) return;
    controller.abort();
  });
  return controller.signal;
}

/** Injects the disconnect signal of the current request (Ф3). */
export const ClientAbort = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AbortSignal =>
    clientAbortSignal(ctx.switchToHttp().getResponse<Response>()),
);

/**
 * Domain error for cancelled work. 499 is nginx's "client closed request";
 * the response is written to a closed socket and nobody observes it.
 */
export function abortedError(): DomainError {
  return new DomainError({
    code: ABORTED,
    httpStatus: 499,
    message: 'The client closed the connection',
  });
}

/** Stops the caller when the client is already gone; no-op without a signal. */
export function assertNotAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortedError();
}
