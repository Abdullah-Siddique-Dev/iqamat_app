import { fileURLToPath } from 'node:url';
import { migrate } from '../src/db/migrate';

const databaseUrl = process.env['MIGRATION_DATABASE_URL'];
if (!databaseUrl) throw new Error('Missing or invalid environment variables: MIGRATION_DATABASE_URL');

// Same depth from scripts/ (development) and dist/ (Docker image)
const dir = fileURLToPath(new URL('../../../database/migrations', import.meta.url));
const applied = await migrate({ databaseUrl, dir, log: () => undefined });
console.log(applied.length > 0 ? `Applied: ${applied.join(', ')}` : 'Nothing to apply');
