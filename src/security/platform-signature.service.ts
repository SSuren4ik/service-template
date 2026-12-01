import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { platformConfig } from '../config/configuration';
import {
  type CanonicalRequest,
  canonicalRequestString,
  SIGNATURE_VERSION,
} from './signature-canonical';

/** Request headers of the platform facade. */
export const API_KEY_HEADER = 'x-api-key';
export const TIMESTAMP_HEADER = 'x-timestamp';
export const SIGNATURE_HEADER = 'x-signature';
export const SIGNATURE_VERSION_HEADER = 'x-signature-version';

export type SignatureRejectionReason =
  | 'not_configured'
  | 'missing_api_key'
  | 'invalid_api_key'
  | 'missing_signature_version'
  | 'unsupported_signature_version'
  | 'missing_timestamp'
  | 'invalid_timestamp'
  | 'stale_timestamp'
  | 'missing_signature'
  | 'invalid_signature';

export type SignatureCheck =
  { ok: true } | { ok: false; reason: SignatureRejectionReason };

/** The signed parts of a request (ADR-006). */
export type SignatureRequest = CanonicalRequest;

export interface SignatureInput {
  method: string;
  path: string;
  query?: string;
  /** Unix timestamp in seconds (checked before the signature). */
  timestamp?: string;
  rawBody?: Buffer | string;
  apiKey?: string;
  signatureVersion?: string;
  /** Hex HMAC-SHA256. */
  signature?: string;
}

const TIMESTAMP_PATTERN = /^\d{1,12}$/;
const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/i;

/**
 * Compares two secrets in constant time. Both values are hashed first so the
 * comparison does not leak the length of the expected value.
 */
function constantTimeEquals(left: string, right: string): boolean {
  const leftDigest = createHash('sha256').update(left).digest();
  const rightDigest = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

/**
 * Verifies platform requests: API key, signature version, timestamp window and
 * `HMAC-SHA256(secret, canonical signature string)` (ADR-006).
 *
 * The signature covers the method, path, sorted query and a SHA-256 of the
 * exact request body, so an intercepted signature cannot be reused for another
 * operation or payload. An exact replay of an already processed request is
 * harmless: quote/confirm idempotency returns the stored response and the
 * ledger never creates a second record.
 */
@Injectable()
export class PlatformSignatureService {
  private readonly apiKey: string;
  private readonly hmacSecret: string;
  private readonly windowSeconds: number;

  constructor(
    @Inject(platformConfig.KEY)
    config: ConfigType<typeof platformConfig>,
  ) {
    this.apiKey = config.apiKey;
    this.hmacSecret = config.hmacSecret;
    this.windowSeconds = config.hmacWindowSeconds;
  }

  /** Both the API key and the HMAC secret must come from ENV. */
  get configured(): boolean {
    return this.apiKey.length > 0 && this.hmacSecret.length > 0;
  }

  get replayWindowSeconds(): number {
    return this.windowSeconds;
  }

  /** `HMAC-SHA256(secret, canonical signature string)` as lowercase hex. */
  sign(request: SignatureRequest): string {
    if (!this.configured) {
      throw new Error('Platform HMAC secret is not configured');
    }

    return createHmac('sha256', this.hmacSecret)
      .update(canonicalRequestString(request))
      .digest('hex');
  }

  /**
   * Checks all headers. `nowMs` is injectable so that tests and callers can
   * pin the clock; the check is otherwise purely in-memory.
   */
  check(input: SignatureInput, nowMs: number = Date.now()): SignatureCheck {
    if (!this.configured) {
      return { ok: false, reason: 'not_configured' };
    }

    if (!input.apiKey) return { ok: false, reason: 'missing_api_key' };
    if (!constantTimeEquals(input.apiKey, this.apiKey)) {
      return { ok: false, reason: 'invalid_api_key' };
    }

    if (!input.signatureVersion) {
      return { ok: false, reason: 'missing_signature_version' };
    }
    if (input.signatureVersion !== SIGNATURE_VERSION) {
      return { ok: false, reason: 'unsupported_signature_version' };
    }

    const timestamp = input.timestamp;
    if (!timestamp) return { ok: false, reason: 'missing_timestamp' };
    if (!TIMESTAMP_PATTERN.test(timestamp)) {
      return { ok: false, reason: 'invalid_timestamp' };
    }

    const timestampSeconds = Number(timestamp);
    const nowSeconds = Math.floor(nowMs / 1000);
    if (Math.abs(nowSeconds - timestampSeconds) > this.windowSeconds) {
      return { ok: false, reason: 'stale_timestamp' };
    }

    const signature = input.signature;
    if (!signature) return { ok: false, reason: 'missing_signature' };
    if (!SIGNATURE_PATTERN.test(signature)) {
      return { ok: false, reason: 'invalid_signature' };
    }

    const expected = this.sign({
      method: input.method,
      path: input.path,
      query: input.query,
      timestamp,
      rawBody: input.rawBody,
    });
    if (!constantTimeEquals(signature.toLowerCase(), expected)) {
      return { ok: false, reason: 'invalid_signature' };
    }

    return { ok: true };
  }
}
