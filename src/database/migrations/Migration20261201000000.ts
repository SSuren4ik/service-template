import { Migration } from '@mikro-orm/migrations';

/**
 * Initial schema of the template: the idempotency table of the security
 * module. Every new entity of a concrete service gets its own migration.
 */
export class Migration20261201000000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table "idempotency_keys" ("id" serial primary key, "scope" varchar(32) not null, "key" varchar(128) not null, "request_hash" varchar(64) not null, "response" jsonb null, "status_code" int null, "expires_at" timestamptz not null, "created_at" timestamptz not null);`,
    );
    this.addSql(
      `create index "idempotency_keys_expires_at_index" on "idempotency_keys" ("expires_at");`,
    );
    this.addSql(
      `alter table "idempotency_keys" add constraint "idempotency_keys_scope_key_unique" unique ("scope", "key");`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "idempotency_keys" cascade;`);
  }
}
