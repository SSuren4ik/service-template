import { Injectable } from '@nestjs/common';
import { MikroORM } from '@mikro-orm/core';
import type { IdempotencyScope } from '../entities/enums';
import { IdempotencyKey } from '../entities/idempotency-key.entity';

export interface NewIdempotencyKey {
  scope: IdempotencyScope;
  key: string;
  requestHash: string;
  expiresAt: Date;
}

export interface IdempotencyResult {
  statusCode: number;
  response: Record<string, unknown>;
}

@Injectable()
export class IdempotencyRepository {
  constructor(private readonly orm: MikroORM) {}

  private em() {
    return this.orm.em.fork();
  }

  /**
   * Reserves the key. Throws `UniqueConstraintViolationException` when the same
   * (scope, key) pair already exists — callers treat it as a duplicate request.
   */
  async create(input: NewIdempotencyKey): Promise<IdempotencyKey> {
    const em = this.em();
    const record = em.create(IdempotencyKey, input);
    await em.flush();
    return record;
  }

  find(scope: IdempotencyScope, key: string): Promise<IdempotencyKey | null> {
    return this.em().findOne(IdempotencyKey, { scope, key });
  }

  /** Releases a reservation, e.g. when the handler failed or the key expired. */
  async delete(scope: IdempotencyScope, key: string): Promise<number> {
    return this.em().nativeDelete(IdempotencyKey, { scope, key });
  }

  async complete(
    scope: IdempotencyScope,
    key: string,
    result: IdempotencyResult,
  ): Promise<IdempotencyKey | null> {
    const em = this.em();
    const record = await em.findOne(IdempotencyKey, { scope, key });
    if (!record) return null;
    record.statusCode = result.statusCode;
    record.response = result.response;
    await em.flush();
    return record;
  }

  /** Removes expired keys; returns the number of deleted rows. */
  async deleteExpired(before: Date): Promise<number> {
    return this.em().nativeDelete(IdempotencyKey, {
      expiresAt: { $lte: before },
    });
  }
}
