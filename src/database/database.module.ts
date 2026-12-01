import { Module, type OnApplicationBootstrap } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { MikroORM } from '@mikro-orm/core';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import type { Options } from '@mikro-orm/postgresql';
import { AppLogger } from '../common/logger/app.logger';
import { databaseConfig } from '../config/configuration';
import { DatabaseHealthService } from './database-health.service';
import { DatabaseTransaction } from './database-transaction.service';
import { createMikroOrmConfig } from './mikro-orm.config';
import { IdempotencyRepository } from './repositories/idempotency.repository';

/**
 * Database access of the service.
 *
 * Repositories are the only place that touches the ORM; use-cases depend on
 * repositories and on `DatabaseTransaction` (one transaction per unit of
 * work), never on `EntityManager` directly.
 */
@Module({
  imports: [
    MikroOrmModule.forRootAsync({
      inject: [databaseConfig.KEY],
      useFactory: (config: ConfigType<typeof databaseConfig>): Options =>
        createMikroOrmConfig(config.url),
    }),
  ],
  providers: [
    DatabaseHealthService,
    DatabaseTransaction,
    IdempotencyRepository,
  ],
  exports: [DatabaseHealthService, DatabaseTransaction, IdempotencyRepository],
})
export class DatabaseModule implements OnApplicationBootstrap {
  constructor(
    private readonly orm: MikroORM,
    private readonly logger: AppLogger,
  ) {}

  /** Pending migrations are applied before the service starts serving. */
  async onApplicationBootstrap(): Promise<void> {
    await this.orm.getMigrator().up();
    this.logger.log({ msg: 'database_migrations_applied' });
  }
}
