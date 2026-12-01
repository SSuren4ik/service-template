import { config as loadEnv } from 'dotenv';
import { Migrator } from '@mikro-orm/migrations';
import { defineConfig, PostgreSqlDriver } from '@mikro-orm/postgresql';
import { entities } from './entities';

/**
 * Single source of truth for the ORM configuration: used by the Nest
 * `DatabaseModule`, by the MikroORM CLI and by tests.
 *
 * A brand new option object is built on every call so that each ORM instance
 * gets its own extension instances (the migrator keeps a reference to the ORM).
 */
export function createMikroOrmConfig(clientUrl?: string) {
  return defineConfig({
    driver: PostgreSqlDriver,
    clientUrl: clientUrl ?? process.env.DATABASE_URL,
    entities,
    extensions: [Migrator],
    migrations: {
      path: './dist/database/migrations',
      pathTs: './src/database/migrations',
      transactional: true,
    },
  });
}

loadEnv({ quiet: true });

export const mikroOrmConfig = createMikroOrmConfig();

export default mikroOrmConfig;
