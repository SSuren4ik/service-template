import { decideTestDatabase } from './docker';

/**
 * Regression guard for the suite database decision (016). A `TEST_DATABASE_URL`
 * that leaked from `.env` used to enable the Postgres suites in some files and
 * not others, depending on import order; the suite must only follow an
 * explicitly exported value.
 */
describe('decideTestDatabase', () => {
  it('uses an explicitly exported TEST_DATABASE_URL', () => {
    expect(
      decideTestDatabase({
        testDatabaseUrl:
          'postgresql://service:secret@localhost:55432/service_test',
        dockerAvailable: true,
      }),
    ).toEqual({
      externalUrl: 'postgresql://service:secret@localhost:55432/service_test',
      useContainer: false,
    });
  });

  it('trims the configured url', () => {
    expect(
      decideTestDatabase({
        testDatabaseUrl: '  postgresql://db/test  ',
        dockerAvailable: false,
      }).externalUrl,
    ).toBe('postgresql://db/test');
  });

  it('ignores a blank value so an empty setting cannot enable the suites', () => {
    expect(
      decideTestDatabase({ testDatabaseUrl: '   ', dockerAvailable: true }),
    ).toEqual({ externalUrl: undefined, useContainer: true });
  });

  it('falls back to Testcontainers when Docker is available', () => {
    expect(decideTestDatabase({ dockerAvailable: true })).toEqual({
      externalUrl: undefined,
      useContainer: true,
    });
  });

  it('skips the Postgres suites when neither a url nor Docker is available', () => {
    expect(decideTestDatabase({ dockerAvailable: false })).toEqual({
      externalUrl: undefined,
      useContainer: false,
    });
  });
});
