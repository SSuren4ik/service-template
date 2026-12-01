import { IdempotencyKey } from './idempotency-key.entity';

/**
 * Single list of the ORM entities. MikroORM is configured with it, so a new
 * entity must be registered here as well.
 */
export const entities = [IdempotencyKey];
