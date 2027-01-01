import { CARD_LEVELS, CARD_TIERS, ROLE_KEYS } from '@iqamat/contracts';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../apps/api/test/testEnv';

// Runs as iqamat_api. Every test is rolled back.
const db = new pg.Client({ connectionString: testDatabaseUrl('TEST_DATABASE_URL') });
beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(() => db.query('begin'));
afterEach(() => db.query('rollback'));

const UNIQUE = '23505';
const CHECK = '23514';
const FOREIGN_KEY = '23503';
const NO_PRIVILEGE = '42501';

const refused = (sql: string, code: string) => expect(db.query(sql)).rejects.toMatchObject({ code });

const addUser = (email: string, role: string | null) =>
  db.query(
    `insert into users (email, full_name, status, role_key)
     values ($1, 'Test', case when $2::text is null then 'pending' else 'approved' end, $2)`,
    [email, role],
  );
const addArea = (name: string) => db.query('insert into dars_areas (name) values ($1)', [name]);
const idOf = (email: string) => `(select id from users where email = '${email}')`;
const areaId = (name: string) => `(select id from dars_areas where name = '${name}')`;

describe('reference data', () => {
  it('has exactly the roles of the shared contract', async () => {
    const { rows } = await db.query<{ key: string }>('select key from roles');
    expect(rows.map((row) => row.key).sort()).toEqual([...ROLE_KEYS].sort());
  });

  it('has every tier and level once', async () => {
    const { rows } = await db.query<{ card: string }>("select tier || level as card from cards");
    const expected = CARD_TIERS.flatMap((tier) => CARD_LEVELS.map((level) => tier + level));
    expect(rows.map((row) => row.card).sort()).toEqual(expected.sort());
  });

  it('starts with Research, IT and HR', async () => {
    const { rows } = await db.query('select name, head_role_key as role from departments order by name');
    expect(rows).toEqual([
      { name: 'HR', role: 'hr_head' },
      { name: 'IT', role: 'it_head' },
      { name: 'Research', role: 'research_head' },
    ]);
  });
});

describe('users', () => {
  it('treats emails as equal regardless of case', async () => {
    await addUser('a@example.com', null);
    await refused("insert into users (email, full_name) values ('A@Example.com', 'X')", UNIQUE);
  });

  it('starts as pending', async () => {
    const { rows } = await db.query("insert into users (email, full_name) values ('a@example.com', 'X') returning status");
    expect(rows[0]).toEqual({ status: 'pending' });
  });

  it('cannot be approved without a role', () =>
    refused("insert into users (email, full_name, status) values ('a@example.com', 'X', 'approved')", CHECK));

  it('needs a known role', () =>
    refused("insert into users (email, full_name, role_key) values ('a@example.com', 'X', 'king')", FOREIGN_KEY));

  it('needs a name', () => refused("insert into users (email, full_name) values ('a@example.com', ' ')", CHECK));

  it.each(['md', 'research_head', 'it_head', 'hr_head'])('allows one %s', async (role) => {
    await addUser('a@example.com', role);
    await refused(
      `insert into users (email, full_name, status, role_key) values ('b@example.com', 'X', 'approved', '${role}')`,
      UNIQUE,
    );
  });

  it('allows several people in the other roles', async () => {
    await addUser('a@example.com', 'committee');
    await addUser('b@example.com', 'committee');
  });

  it('deletes the password with the person', async () => {
    await addUser('a@example.com', 'committee');
    await db.query(`insert into user_credentials (user_id, password_hash) values (${idOf('a@example.com')}, 'x')`);
    await db.query("delete from users where email = 'a@example.com'");
    expect((await db.query('select 1 from user_credentials')).rowCount).toBe(0);
  });
});

describe('departments', () => {
  it('allows one Research, one IT and one HR department', () =>
    refused("insert into departments (name, head_role_key) values ('HR 2', 'hr_head')", UNIQUE));

  it('treats names as equal regardless of case', async () => {
    await db.query("insert into departments (name) values ('Finance')");
    await refused("insert into departments (name) values ('FINANCE')", UNIQUE);
  });

  it('cannot be headed by a role that is not a head', () =>
    refused("insert into departments (name, head_role_key) values ('X', 'committee')", CHECK));

  it('needs a name or an area', () => refused('insert into departments default values', CHECK));

  it('cannot have both a name and an area', async () => {
    await addArea('One');
    await refused(
      `insert into departments (name, dars_area_id, head_role_key) values ('X', ${areaId('One')}, 'representative')`,
      CHECK,
    );
  });

  it('gives an area to a Representative only', async () => {
    await addArea('One');
    await refused(`insert into departments (dars_area_id) values (${areaId('One')})`, CHECK);
  });

  it('gives a Representative one area', async () => {
    await addUser('rep@example.com', 'representative');
    await addArea('One');
    await addArea('Two');
    const insert = (area: string) =>
      `insert into departments (dars_area_id, head_role_key, head_id)
       values (${areaId(area)}, 'representative', ${idOf('rep@example.com')})`;
    await db.query(insert('One'));
    await refused(insert('Two'), UNIQUE);
  });

  it('cannot have one person as head and Trainee', async () => {
    await addUser('a@example.com', 'department_head');
    await refused(
      `insert into departments (name, head_id, trainee_id) values ('X', ${idOf('a@example.com')}, ${idOf('a@example.com')})`,
      CHECK,
    );
  });

  it('keeps department and members when the head is deleted', async () => {
    await addUser('head@example.com', 'department_head');
    await addUser('member@example.com', 'committee');
    await db.query(`insert into departments (name, head_id) values ('Finance', ${idOf('head@example.com')})`);
    await db.query(
      `insert into department_members (department_id, user_id)
       select id, ${idOf('member@example.com')} from departments where name = 'Finance'`,
    );
    await db.query("delete from users where email = 'head@example.com'");
    const { rows } = await db.query(
      `select d.head_id, count(m.user_id) as members from departments d
       left join department_members m on m.department_id = d.id where d.name = 'Finance' group by d.id`,
    );
    expect(rows).toEqual([{ head_id: null, members: '1' }]);
  });

  it('lets a person join several departments, each once', async () => {
    await addUser('a@example.com', 'committee');
    const join = (name: string) =>
      `insert into department_members (department_id, user_id)
       select id, ${idOf('a@example.com')} from departments where name = '${name}'`;
    await db.query(join('IT'));
    await db.query(join('Research'));
    await refused(join('IT'), UNIQUE);
  });
});

describe('API account', () => {
  it.each([
    ['create a table', 'create table public.x (id int)'],
    ['change a table', 'alter table public.users add column x int'],
    ['drop a table', 'drop table public.users'],
    ['empty a table', 'truncate public.users'],
    ['read the migration history', 'select * from public.pgmigrations'],
  ])('cannot %s', (_name, sql) => refused(sql, NO_PRIVILEGE));
});
