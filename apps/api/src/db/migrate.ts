import { runner } from 'node-pg-migrate';

export interface MigrateOptions {
  databaseUrl: string;
  dir: string;
  log: (message: string) => void;
}

/** Applies all new migrations in one transaction and returns their names. */
export async function migrate({ databaseUrl, dir, log }: MigrateOptions): Promise<string[]> {
  const applied = await runner({
    databaseUrl,
    dir,
    direction: 'up',
    migrationsTable: 'pgmigrations',
    checkOrder: true,
    singleTransaction: true,
    log,
  });
  return applied.map((migration) => migration.name);
}
