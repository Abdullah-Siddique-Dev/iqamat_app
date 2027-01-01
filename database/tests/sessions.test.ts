import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../apps/api/test/testEnv';

// Runs as iqamat_api. Every test is rolled back.
const db = new pg.Client({ connectionString: testDatabaseUrl('TEST_DATABASE_URL') });
beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(async () => {
  await db.query('begin');
  await db.query("insert into users (email, full_name) values ('s@example.com', 'Test')");
});
afterEach(() => db.query('rollback'));

const UNIQUE = '23505';
const CHECK = '23514';
const USER = "(select id from users where email = 's@example.com')";

const addRefresh = (hash: string) =>
  db.query(
    `insert into refresh_tokens (user_id, family_id, token_hash, expires_at)
     values (${USER}, gen_random_uuid(), $1::bytea, now() + interval '1 day')`,
    [hash],
  );
const addCode = (purpose: string, hash: string) =>
  db.query(
    `insert into email_tokens (user_id, purpose, token_hash, expires_at)
     values (${USER}, $1, $2::bytea, now() + interval '1 hour')`,
    [purpose, hash],
  );

describe('sessions', () => {
  it('stores a token hash once', async () => {
    await addRefresh('same');
    await expect(addRefresh('same')).rejects.toMatchObject({ code: UNIQUE });
  });

  it('stores a code hash once', async () => {
    await addCode('verify_email', 'same');
    await expect(addCode('reset_password', 'same')).rejects.toMatchObject({ code: UNIQUE });
  });

  it('knows only two kinds of code', async () => {
    await expect(addCode('sign_in', 'x')).rejects.toMatchObject({ code: CHECK });
  });

  it('disappear with the person', async () => {
    await addRefresh('a');
    await addCode('verify_email', 'b');
    await db.query(`delete from users where id = ${USER}`);
    const { rows } = await db.query(
      `select (select count(*)::int from refresh_tokens where token_hash = 'a'::bytea) as sessions,
              (select count(*)::int from email_tokens where token_hash = 'b'::bytea) as codes`,
    );
    expect(rows[0]).toEqual({ sessions: 0, codes: 0 });
  });
});
