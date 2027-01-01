import type { Pool, PoolClient } from './pool';

/** Runs `fn` in one transaction: commit on success, rollback on any error. */
export async function withTx<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      broken = rollbackError as Error; // unusable connection: remove it from the pool
    }
    throw error;
  } finally {
    client.release(broken);
  }
}
