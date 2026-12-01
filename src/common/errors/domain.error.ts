/**
 * A failure of the domain layer: it carries a stable machine-readable `code`
 * and the HTTP status the API should answer with, but knows nothing about
 * NestJS/Express. `DomainExceptionFilter` is the only place that turns it into
 * an HTTP response.
 *
 * `message` is safe to return to the caller: provider text, request payloads and
 * personal identifiers must never be used here.
 */
export interface DomainErrorOptions {
  code: string;
  httpStatus: number;
  message: string;
  /**
   * Extra non-sensitive body fields. Reserved for backward-compatible details
   * (for example the `reason` of `PROVIDER_BUSY`); never put PII here.
   */
  details?: Record<string, unknown>;
}

export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly details: Record<string, unknown>;

  constructor(options: DomainErrorOptions) {
    super(options.message);
    this.name = 'DomainError';
    this.code = options.code;
    this.httpStatus = options.httpStatus;
    this.details = options.details ?? {};
  }
}
