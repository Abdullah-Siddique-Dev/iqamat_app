import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../apps/api/test/testEnv';

// Runs as iqamat_api. Every test is rolled back.
const db = new pg.Client({ connectionString: testDatabaseUrl('TEST_DATABASE_URL') });
beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(async () => {
  await db.query('begin');
  await db.query("insert into users (email, full_name) values ('h@example.com', 'Test')");
});
afterEach(() => db.query('rollback'));

const UNIQUE = '23505';
const CHECK = '23514';
const FORBIDDEN = '42501';
const USER = "(select id from users where email = 'h@example.com')";

const askCard = () => db.query(`insert into card_change_requests (user_id, requested_card_id) values (${USER}, 2)`);
const askRole = (kind: string, role: string | null) =>
  db.query(`insert into role_change_requests (target_user_id, kind, requested_role) values (${USER}, $1, $2)`, [
    kind,
    role,
  ]);

describe('requests', () => {
  it('allow one waiting card request per person', async () => {
    await askCard();
    await db.query("update card_change_requests set status = 'rejected'");
    await askCard();
    await expect(askCard()).rejects.toMatchObject({ code: UNIQUE });
  });

  it('allow one waiting role request per person', async () => {
    await askRole('change', 'committee');
    await expect(askRole('remove', null)).rejects.toMatchObject({ code: UNIQUE });
  });

  it.each([
    ['change', null],
    ['remove', 'committee'],
    ['other', 'committee'],
  ])('refuse kind %s with role %s', async (kind, role) => {
    await expect(askRole(kind, role)).rejects.toMatchObject({ code: CHECK });
  });

  it('and permissions disappear with the person', async () => {
    await askCard();
    await askRole('change', 'committee');
    await db.query(`insert into user_permissions (user_id, permission) values (${USER}, 'approve_users')`);
    await db.query(`delete from users where id = ${USER}`);
    const { rows } = await db.query(
      `select (select count(*)::int from card_change_requests) + (select count(*)::int from role_change_requests)
            + (select count(*)::int from user_permissions) as left`,
    );
    expect(rows[0]).toEqual({ left: 0 });
  });
});

describe('history', () => {
  const add = () =>
    db.query("insert into audit_log (action, subject_type, subject_id) values ('user_rejected', 'user', 'x')");

  it.each([
    ['changed', "update audit_log set action = 'other'"],
    ['deleted', 'delete from audit_log'],
    ['emptied', 'truncate audit_log'],
  ])('cannot be %s by the API', async (_name, sql) => {
    await add();
    await expect(db.query(sql)).rejects.toMatchObject({ code: FORBIDDEN });
  });
});
