import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../../test/testEnv';
import { createPool, type PoolClient } from '../../db/pool';
import { createMd } from './createMd';

const pool = createPool(testDatabaseUrl('TEST_DATABASE_URL'));
let client: PoolClient;
beforeAll(async () => {
  client = await pool.connect();
});
afterAll(async () => {
  client.release();
  await pool.end();
});
beforeEach(() => client.query('begin'));
afterEach(() => client.query('rollback'));

const addPerson = (email: string, verified: boolean) =>
  client.query(
    "insert into users (email, full_name, email_verified_at) values ($1, 'Test', case when $2 then now() end)",
    [email, verified],
  );

describe('createMd', () => {
  it('approves a confirmed person as MD', async () => {
    await addPerson('first@gmail.com', true);
    await createMd(client, 'First@gmail.com');
    const { rows } = await client.query("select status, role_key from users where email = 'first@gmail.com'");
    expect(rows[0]).toEqual({ status: 'approved', role_key: 'md' });
  });

  it('works only once', async () => {
    await addPerson('first@gmail.com', true);
    await addPerson('second@gmail.com', true);
    await createMd(client, 'first@gmail.com');
    await expect(createMd(client, 'second@gmail.com')).rejects.toThrow('already an MD');
  });

  it('refuses an unknown or unconfirmed email', async () => {
    await addPerson('first@gmail.com', false);
    await expect(createMd(client, 'first@gmail.com')).rejects.toThrow('No pending account');
    await expect(createMd(client, 'nobody@gmail.com')).rejects.toThrow('No pending account');
  });
});
