import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from '../src/db/migrate';
import { testDatabaseUrl } from './testEnv';

/** Rebuilds the test database from the migrations, starting from nothing. */
export default async function setup(): Promise<void> {
  const apiDatabase = new URL(testDatabaseUrl('TEST_DATABASE_URL')).pathname;
  const databaseUrl = testDatabaseUrl('TEST_MIGRATION_DATABASE_URL');
  if (new URL(databaseUrl).pathname !== apiDatabase) throw new Error('Both test URLs must name the same database');

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('drop schema public cascade; create schema public');
  } finally {
    await client.end();
  }
  const dir = fileURLToPath(new URL('../../../database/migrations', import.meta.url));
  await migrate({ databaseUrl, dir, log: () => undefined });
}
