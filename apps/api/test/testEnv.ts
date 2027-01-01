import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));

/** Locally the values come from apps/api/.env; in CI from the job. */
function required(name: string): string {
  if (!process.env[name] && existsSync(envFile)) process.loadEnvFile(envFile);
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Tests erase this database, so refuse anything not named as a test database. */
export function testDatabaseUrl(name: 'TEST_DATABASE_URL' | 'TEST_MIGRATION_DATABASE_URL'): string {
  const value = required(name);
  const database = new URL(value).pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(database)) throw new Error(`${name} must point to a database whose name ends in _test`);
  return value;
}
