import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppLogger } from '../common/logger/app.logger';
import {
  API_KEY_HEADER,
  PlatformSignatureService,
  SIGNATURE_HEADER,
  SIGNATURE_VERSION_HEADER,
  TIMESTAMP_HEADER,
} from './platform-signature.service';
import { splitRequestUrl } from './signature-canonical';

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Guard for every platform-facing `/v1` route: verifies `X-Api-Key`,
 * `X-Signature-Version`, `X-Timestamp` and `X-Signature` before the handler
 * runs.
 *
 * Requires the application to be created with `rawBody: true` (see
 * `src/main.ts`) so that the body hash is checked against the exact bytes the
 * platform sent. Without configured credentials the guard fails closed.
 */
@Injectable()
export class PlatformAuthGuard implements CanActivate {
  constructor(
    private readonly signatures: PlatformSignatureService,
    private readonly logger: AppLogger,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<RawBodyRequest<Request>>();

    const { path, query } = splitRequestUrl(
      request.originalUrl ?? request.url ?? '',
    );

    const result = this.signatures.check({
      apiKey: firstHeader(request.headers[API_KEY_HEADER]),
      signatureVersion: firstHeader(request.headers[SIGNATURE_VERSION_HEADER]),
      method: request.method,
      path,
      query,
      timestamp: firstHeader(request.headers[TIMESTAMP_HEADER]),
      signature: firstHeader(request.headers[SIGNATURE_HEADER]),
      rawBody: request.rawBody,
    });

    if (result.ok) return true;

    // Only the rejection reason, method and route are logged — never header
    // values, the body or the payload.
    this.logger.warn({
      msg: 'platform_request_rejected',
      reason: result.reason,
      method: request.method,
      path,
    });

    if (result.reason === 'not_configured') {
      throw new ServiceUnavailableException({
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Platform authentication is not configured',
      });
    }

    throw new UnauthorizedException({
      code: 'INVALID_SIGNATURE',
      message: 'Invalid or missing request signature',
    });
  }
}
