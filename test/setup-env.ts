import 'reflect-metadata';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';
process.env.SERVICE_NAME = 'service-template';
// Webhook delivery is exercised with an explicit dispatcher and a local
// receiver, never by the background timer.
process.env.WEBHOOKS_ENABLED = 'false';
process.env.PLATFORM_WEBHOOK_URL = '';
process.env.PLATFORM_WEBHOOK_SECRET = '';
// The suite database is a test-run decision, not application configuration:
// only an explicitly exported `TEST_DATABASE_URL` may enable the external
// Postgres suites. `.env` is loaded later by the ORM config (dotenv does not
// override an existing key), so pinning it here keeps the decision independent
// of module import order instead of letting `.env` flip it mid-suite.
process.env.TEST_DATABASE_URL ??= '';
process.env.DATABASE_URL ??=
  'postgresql://service:service_dev_password@localhost:5432/service_test';
