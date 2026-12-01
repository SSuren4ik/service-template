import { Injectable } from '@nestjs/common';
import { MikroORM } from '@mikro-orm/core';

const PING_TIMEOUT_MS = 2_000;

/**
 * Cheap database readiness probe (not a replacement for liveness).
 *
 * Readiness is allowed to depend on Postgres: it tells an orchestrator whether
 * traffic can be routed. Liveness (`GET /health`) stays dependency-free so a
 * database outage does not cause restart loops.
 */
@Injectable()
export class DatabaseHealthService {
  constructor(private readonly orm: MikroORM) {}

  async ping(): Promise<boolean> {
    const query = this.orm.em.getConnection().execute('select 1');
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('db_ping_timeout')),
        PING_TIMEOUT_MS,
      );
    });

    try {
      await Promise.race([query, timeout]);
      return true;
    } catch {
      // If the query settles after the timeout, its rejection must not become
      // an unhandled promise rejection.
      query.catch(() => undefined);
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
