import { execFileSync } from 'node:child_process';
import type { MikroORM } from '@mikro-orm/core';
import { PostgreSqlContainer } from '@testcontainers/postgresql';

/**
 * PostgreSQL suites need a real database. By default a Testcontainers
 * container is started; when Docker is not available (a stopped Docker
 * Desktop, a CI job without a daemon) a throwaway database can be supplied via
 * `TEST_DATABASE_URL`. Otherwise the suites are skipped with a warning.
 */
export function isDockerAvailable(): boolean {
  try {
    // `docker info` may still exit 0 without a daemon, `docker version` does not.
    const output = execFileSync(
      'docker',
      ['version', '--format', '{{.Server.Version}}'],
      {
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 10_000,
      },
    );

    return output.toString().trim().length > 0;
  } catch {
    return false;
  }
}

const dockerAvailable = isDockerAvailable();

export interface TestDatabaseDecision {
  /** External database from the process environment, when provided. */
  externalUrl?: string;
  /** Whether Testcontainers can provide a database. */
  useContainer: boolean;
}

/**
 * Chooses the suite database from the process environment only: an explicitly
 * exported `TEST_DATABASE_URL` wins over Testcontainers; without either, the
 * Postgres suites are skipped. `.env` is application configuration loaded later
 * by the ORM and must not flip this decision, otherwise whether money-flow
 * suites run would depend on module import order.
 */
export function decideTestDatabase(input: {
  testDatabaseUrl?: string;
  dockerAvailable: boolean;
}): TestDatabaseDecision {
  const url = input.testDatabaseUrl?.trim();
  if (url) return { externalUrl: url, useContainer: false };
  return { useContainer: input.dockerAvailable };
}

const decision = decideTestDatabase({
  testDatabaseUrl: process.env.TEST_DATABASE_URL,
  dockerAvailable,
});
const externalDatabaseUrl = decision.externalUrl;

export const hasTestDatabase =
  Boolean(externalDatabaseUrl) || decision.useContainer;

export const describeWithPostgres = hasTestDatabase ? describe : describe.skip;

export interface TestDatabase {
  uri: string;
  stop(): Promise<void>;
}

export async function startTestDatabase(): Promise<TestDatabase> {
  if (externalDatabaseUrl) {
    return { uri: externalDatabaseUrl, stop: async () => undefined };
  }

  const container = await new PostgreSqlContainer('postgres:16-alpine')
    .withStartupTimeout(180_000)
    .start();

  return {
    uri: container.getConnectionUri(),
    stop: async () => {
      await container.stop();
    },
  };
}

/**
 * Clears transactional state between tests in a shared suite database.
 * Postgres suites run sequentially against the same schema, so without this
 * the idempotency and outbox checks see rows left behind by earlier tests.
 */
export async function truncateTransactionalData(orm: MikroORM): Promise<void> {
  await orm.em
    .getConnection()
    .execute('truncate table idempotency_keys restart identity cascade');
}

if (!hasTestDatabase) {
  console.warn(
    '[database tests] No database available: PostgreSQL integration tests are skipped. ' +
      'Start Docker (Testcontainers) or export TEST_DATABASE_URL to a throwaway database ' +
      '(`TEST_DATABASE_URL=... npm test -- --runInBand`) and re-run. Values from `.env` ' +
      'are application configuration and are not used by the test suites.',
  );
}
