import { Injectable } from '@nestjs/common';
import { MikroORM, type EntityManager } from '@mikro-orm/core';

/**
 * Runs a unit of work in one database transaction (032, ADR-003).
 *
 * The operation status, its audit event and the outbound webhook outbox row are
 * three writes that belong together: either all of them are stored or none of
 * them is. A "success" in the ledger without a webhook for the platform is
 * not representable any more.
 *
 * The handler receives the transactional `EntityManager`. Repositories take it
 * as an argument and use it as is: a repository that forks its own manager
 * would write on another connection and escape the transaction.
 *
 * The transaction is started on a fresh fork, so concurrent handlers do not
 * share an identity map.
 */
@Injectable()
export class DatabaseTransaction {
  constructor(private readonly orm: MikroORM) {}

  run<T>(handler: (em: EntityManager) => Promise<T>): Promise<T> {
    return this.orm.em.fork().transactional((em) => handler(em));
  }
}
