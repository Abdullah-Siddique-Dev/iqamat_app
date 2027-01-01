import { createPool } from '../src/db/pool';
import { withTx } from '../src/db/tx';
import { createMd } from '../src/modules/users/createMd';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) throw new Error('Missing or invalid environment variables: DATABASE_URL');
const email = process.argv[2];
if (!email) throw new Error('Usage: create-md <email>');

const pool = createPool(databaseUrl);
try {
  await withTx(pool, (tx) => createMd(tx, email));
  console.log('Done. This person is now the MD.');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
