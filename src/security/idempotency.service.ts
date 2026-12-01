import { Inject, Injectable, ConflictException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { platformConfig } from '../config/configuration';
import type { IdempotencyScope } from '../database/entities/enums';
import { IdempotencyRepository } from '../database/repositories/idempotency.repository';
import { hashRequest } from './request-hash';

export const IDEMPOTENCY_KEY_REUSED = 'IDEMPOTENCY_KEY_REUSED';
export const IDEMPOTENCY_IN_PROGRESS = 'IDEMPOTENCY_IN_PROGRESS';

export interface IdempotentResult<T> {
  statusCode: number;
  body: T;
}

export interface IdempotentOutcome<T> extends IdempotentResult<T> {
  /** `true` when the stored response was served instead of running the work. */
  replayed: boolean;
}

function conflict(code: string, message: string): ConflictException {
  return new ConflictException({ code, message });
}

/**
 * Idempotency for write endpoints.
 *
 * The caller picks the scope and the key: the scope is the endpoint family
 * (`example` in the template), the key is the business identifier of the
 * request. The first request reserves the key, runs the handler and stores
 * the response; repeats with the same body get the stored response back, and
 * the same key with another body is a conflict. A failed handler releases the
 * reservation so that a retry can run.
 *
 * The business key also stays unique in the business table, so even a race
 * between two instances cannot create a second record.
 */
@Injectable()
export class IdempotencyService {
  private readonly ttlHours: number;

  constructor(
    private readonly keys: IdempotencyRepository,
    @Inject(platformConfig.KEY)
    config: ConfigType<typeof platformConfig>,
  ) {
    this.ttlHours = config.idempotencyTtlHours;
  }

  async execute<T extends Record<string, unknown>>(
    scope: IdempotencyScope,
    key: string,
    request: unknown,
    handler: () => Promise<IdempotentResult<T>>,
  ): Promise<IdempotentOutcome<T>> {
    const requestHash = hashRequest(request);

    // Two iterations are enough: the second one handles either an expired
    // reservation that was just removed or a concurrent insert that won the
    // unique constraint.
    for (let attempt = 0; attempt < 2; attempt++) {
      const existing = await this.keys.find(scope, key);

      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw conflict(
            IDEMPOTENCY_KEY_REUSED,
            'Idempotency key was already used with a different request body',
          );
        }

        if (existing.expiresAt.getTime() <= Date.now()) {
          await this.keys.delete(scope, key);
          continue;
        }

        if (existing.statusCode == null || existing.response == null) {
          throw conflict(
            IDEMPOTENCY_IN_PROGRESS,
            'A request with this idempotency key is still in progress',
          );
        }

        return {
          statusCode: existing.statusCode,
          body: existing.response as T,
          replayed: true,
        };
      }

      try {
        await this.keys.create({
          scope,
          key,
          requestHash,
          expiresAt: new Date(Date.now() + this.ttlHours * 60 * 60 * 1000),
        });
      } catch (error) {
        if (error instanceof UniqueConstraintViolationException) {
          // Another instance reserved the key first; re-read it.
          continue;
        }
        throw error;
      }

      try {
        const result = await handler();
        await this.keys.complete(scope, key, {
          statusCode: result.statusCode,
          response: result.body,
        });
        return { ...result, replayed: false };
      } catch (error) {
        // Do not poison the key: the platform may retry the same request.
        await this.keys.delete(scope, key);
        throw error;
      }
    }

    throw conflict(
      IDEMPOTENCY_IN_PROGRESS,
      'A request with this idempotency key is still in progress',
    );
  }
}
