import {
  Entity,
  Index,
  type Opt,
  PrimaryKey,
  Property,
  Unique,
} from '@mikro-orm/core';
import type { IdempotencyScope } from './enums';

/**
 * Stored response for a repeated request. A row is created before the work
 * starts (status_code is null) so that concurrent duplicates can be detected.
 */
@Entity({ tableName: 'idempotency_keys' })
@Unique({ properties: ['scope', 'key'] })
@Index({ properties: ['expiresAt'] })
export class IdempotencyKey {
  @PrimaryKey({ type: 'serial' })
  id!: number;

  /** Endpoint family, e.g. quote or confirm. */
  @Property({ type: 'varchar', length: 32 })
  scope!: IdempotencyScope;

  @Property({ type: 'varchar', length: 128 })
  key!: string;

  /** Hash of the request body: the same key with another body is a conflict. */
  @Property({ type: 'varchar', length: 64 })
  requestHash!: string;

  @Property({ type: 'jsonb', nullable: true })
  response?: Record<string, unknown> | null;

  @Property({ type: 'integer', nullable: true })
  statusCode?: number | null;

  @Property({ type: 'timestamptz' })
  expiresAt!: Date;

  @Property({ type: 'timestamptz', onCreate: () => new Date() })
  createdAt: Opt<Date> = new Date();
}
