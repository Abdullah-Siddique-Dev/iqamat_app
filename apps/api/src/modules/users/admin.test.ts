import { randomUUID } from 'node:crypto';
import {
  cardRequestsResponseSchema,
  errorResponseSchema,
  historyResponseSchema,
  meResponseSchema,
  myCardResponseSchema,
  overviewResponseSchema,
  peopleResponseSchema,
  type PermissionKey,
  personResponseSchema,
  ROLE_KEYS,
  type RoleKey,
  roleRequestsResponseSchema,
} from '@iqamat/contracts';
import request, { type Response } from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPeople, type TestPerson } from '../../../test/people';
import { createTestApp } from '../../../test/testApp';
import { testDatabaseUrl } from '../../../test/testEnv';
import { createPool } from '../../db/pool';

const pool = createPool(testDatabaseUrl('TEST_DATABASE_URL'));
const { app } = createTestApp(pool);
const people = createPeople(pool, app);
let md: TestPerson;
beforeEach(async () => {
  md = await people.add({ role: 'md', name: 'The MD', cardId: 1 });
});
afterEach(() => people.removeAll());
afterAll(() => pool.end());

const codeOf = (response: Response) => errorResponseSchema.parse(response.body).error.code;
/** Rows typed by the caller, so a wrong column shows in the comparison. */
const query = async <Row extends object>(sql: string, values: unknown[] = []): Promise<Row[]> =>
  (await pool.query<Row>(sql, values)).rows;
const stored = async (id: string) =>
  (await query<{ status: string; role: string; card: number }>(
    'select status, role_key as role, card_id as card from users where id = $1',
    [id],
  ))[0];
interface Entry {
  action: string;
  requestedBy: string | null;
  actorId: string | null;
  details: { from?: string; to?: string; card?: string };
}
const history = (id: string) =>
  query<Entry>(
    `select action, requested_by as "requestedBy", actor_id as "actorId", details
       from audit_log where subject_id = $1 order by id`,
    [id],
  );
const wait = async () => people.add({ status: 'pending', requestedCardId: 3 });

describe('who may call what', () => {
  const ANY_USER = `/users/${randomUUID()}`;
  const card = { cardId: 1 };
  const role = { roleKey: 'committee' };
  const yes = { approve: true };
  const all = ROLE_KEYS;
  // An unknown id shows the difference without changing anything: 404 when allowed, 403 when not.
  const ENDPOINTS: [method: 'get' | 'post' | 'put' | 'delete', path: string, body: object | undefined, allowed: readonly RoleKey[], status: number][] = [
    ['get', '/overview', undefined, all, 200],
    ['get', '/me/card', undefined, all, 200],
    ['get', '/me/deletion-request', undefined, all, 200],
    ['put', '/me/deletion-request', undefined, all.filter((key) => key !== 'md'), 204],
    ['delete', '/me/deletion-request', undefined, all.filter((key) => key !== 'md'), 204],
    ['get', '/users', undefined, ['hr_head', 'dg', 'md'], 200],
    ['get', '/users?status=pending', undefined, ['md'], 200],
    ['get', '/users?status=rejected', undefined, ['md'], 200],
    ['get', '/users?deletionRequested=true', undefined, ['md'], 200],
    ['delete', ANY_USER, undefined, ['md'], 404],
    ['post', `${ANY_USER}/approve`, { ...role, ...card }, ['md'], 404],
    ['post', `${ANY_USER}/reject`, undefined, ['md'], 404],
    ['put', `${ANY_USER}/role`, role, ['md'], 404],
    ['put', `${ANY_USER}/card`, card, ['md'], 404],
    ['put', `${ANY_USER}/permissions/approve_users`, undefined, ['md'], 404],
    ['delete', `${ANY_USER}/permissions/approve_users`, undefined, ['md'], 404],
    ['get', '/role-change-requests', undefined, ['hr_head', 'md'], 200],
    ['post', '/role-change-requests', { userId: randomUUID(), ...role }, ['hr_head'], 404],
    ['post', '/role-change-requests/999999999/decision', yes, ['md'], 404],
    ['get', '/card-change-requests', undefined, ['md'], 200],
    ['post', '/card-change-requests', { cardId: 999 }, all, 422],
    ['post', '/card-change-requests/999999999/decision', { ...yes, remarks: '' }, ['md'], 404],
    ['put', '/cards/999', { name: 'X', description: '' }, ['md'], 404],
    ['get', '/audit-log', undefined, ['md'], 200],
  ];

  it.each(ROLE_KEYS)('%s', async (key) => {
    const person = key === 'md' ? md : await people.add({ role: key });
    for (const [method, path, body, allowed, status] of ENDPOINTS) {
      const response = await person.call(method, path, body);
      expect(`${method} ${path} ${response.status}`).toBe(`${method} ${path} ${allowed.includes(key) ? status : 403}`);
    }
  });

  it.each(['pending', 'rejected'] as const)('%s: only their own status', async (status) => {
    const person = await people.add({ status });
    expect(meResponseSchema.parse((await person.call('get', '/me').expect(200)).body).data.status).toBe(status);
    for (const [method, path, body] of ENDPOINTS) {
      const response = await person.call(method, path, body);
      expect(`${method} ${path} ${response.status} ${codeOf(response)}`).toBe(`${method} ${path} 403 not_approved`);
    }
  });

  it('nobody without sign-in', async () => {
    for (const [method, path, body] of ENDPOINTS) {
      const response = await request(app)[method](`/api/v1${path}`).send(body);
      expect(`${method} ${path} ${response.status}`).toBe(`${method} ${path} 401`);
    }
  });

  it.each<[PermissionKey, string[]]>([
    ['approve_users', ['get /users?status=pending', 'post approve', 'post reject']],
    ['assign_roles', ['get /users', 'put role']],
    ['assign_cards', ['get /users', 'put card', 'get /card-change-requests']],
    ['view_all_members', ['get /users']],
    ['assign_card_tasks', []],
    ['generate_reports', []],
  ])('%s opens only its own endpoints', async (permission, opened) => {
    const person = await people.add({ role: 'committee', permissions: [permission] });
    const answers = {
      'get /users': await person.call('get', '/users'),
      'get /users?status=pending': await person.call('get', '/users?status=pending'),
      'post approve': await person.call('post', `${ANY_USER}/approve`, { ...role, ...card }),
      'post reject': await person.call('post', `${ANY_USER}/reject`),
      'put role': await person.call('put', `${ANY_USER}/role`, role),
      'put card': await person.call('put', `${ANY_USER}/card`, card),
      'get /card-change-requests': await person.call('get', '/card-change-requests'),
      delete: await person.call('delete', ANY_USER),
      'put permission': await person.call('put', `${ANY_USER}/permissions/approve_users`),
      'get /audit-log': await person.call('get', '/audit-log'),
      'get /role-change-requests': await person.call('get', '/role-change-requests'),
    };
    const open = Object.entries(answers).filter(([, answer]) => answer.status !== 403);
    expect(open.map(([name]) => name)).toEqual(opened);
  });
});

describe('sign-up decisions', () => {
  it('gives role and card together, and records who asked and who approved', async () => {
    const person = await wait();
    await md.call('post', `/users/${person.id}/approve`, { roleKey: 'committee', cardId: 5 }).expect(204);
    expect(await stored(person.id)).toEqual({ status: 'approved', role: 'committee', card: 5 });
    expect(await history(person.id)).toEqual([
      { action: 'user_approved', requestedBy: person.id, actorId: md.id, details: { to: 'committee', card: 'Silver-A' } },
    ]);
    await person.call('get', '/overview').expect(200); // the same session now opens the app
  });

  it('happens once, and a rejected person can still be approved', async () => {
    const person = await wait();
    await md.call('post', `/users/${person.id}/reject`).expect(204);
    expect(codeOf(await md.call('post', `/users/${person.id}/reject`).expect(409))).toBe('already_decided');
    await md.call('post', `/users/${person.id}/approve`, { roleKey: 'general_member', cardId: 3 }).expect(204);
    const again = await md.call('post', `/users/${person.id}/approve`, { roleKey: 'dg', cardId: 3 }).expect(409);
    expect(codeOf(again)).toBe('already_decided');
    expect(await stored(person.id)).toEqual({ status: 'approved', role: 'general_member', card: 3 });
    expect((await history(person.id)).map((entry) => entry.action)).toEqual(['user_rejected', 'user_approved']);
  });

  it('cannot reject a member, give the MD role, an unknown card, or approve an unconfirmed email', async () => {
    const member = await people.add();
    await md.call('post', `/users/${member.id}/reject`).expect(409);
    const person = await wait();
    await md.call('post', `/users/${person.id}/approve`, { roleKey: 'md', cardId: 3 }).expect(422);
    await md.call('post', `/users/${person.id}/approve`, { roleKey: 'committee', cardId: 999 }).expect(422);
    expect(await stored(person.id)).toMatchObject({ status: 'pending', role: null });
    const stranger = await people.add({ status: 'pending', emailVerified: false });
    await md.call('post', `/users/${stranger.id}/approve`, { roleKey: 'committee', cardId: 3 }).expect(404);
    await md.call('get', `/users/${stranger.id}`).expect(404);
  });

  it('with approve_users alone: a General Member with the requested card, nothing more', async () => {
    const helper = await people.add({ permissions: ['approve_users'] });
    const person = await wait();
    await helper.call('post', `/users/${person.id}/approve`, { roleKey: 'committee', cardId: 3 }).expect(403);
    await helper.call('post', `/users/${person.id}/approve`, { roleKey: 'general_member', cardId: 4 }).expect(403);
    await helper.call('post', `/users/${person.id}/approve`, { roleKey: 'general_member', cardId: 3 }).expect(204);
  });
});

describe('roles', () => {
  const setRole = (person: TestPerson, roleKey: string) => md.call('put', `/users/${person.id}/role`, { roleKey });

  it('changes at once and is recorded', async () => {
    const person = await people.add({ role: 'committee' });
    await setRole(person, 'research_head').expect(204);
    expect(meResponseSchema.parse((await person.call('get', '/me')).body).data.roleKey).toBe('research_head');
    expect(await history(person.id)).toEqual([
      { action: 'role_changed', requestedBy: null, actorId: md.id, details: { from: 'committee', to: 'research_head' } },
    ]);
    expect(codeOf(await setRole(person, 'research_head').expect(409))).toBe('no_change');
  });

  it('protects the MD role', async () => {
    const person = await people.add();
    await setRole(person, 'md').expect(422);
    await setRole(md, 'committee').expect(403);
    const deputy = await people.add({ permissions: ['assign_roles'] });
    await deputy.call('put', `/users/${md.id}/role`, { roleKey: 'committee' }).expect(403);
    await deputy.call('put', `/users/${deputy.id}/role`, { roleKey: 'dg' }).expect(403);
    expect(await stored(md.id)).toMatchObject({ role: 'md' });
  });

  it('has one HR, Research and IT Head', async () => {
    for (const role of ['hr_head', 'research_head', 'it_head'] as const) {
      await people.add({ role });
      const person = await people.add();
      expect(codeOf(await setRole(person, role).expect(409))).toBe('role_taken');
    }
  });

  it('has two DGs, also when two are appointed at the same moment', async () => {
    await people.add({ role: 'dg' });
    const first = await people.add({ role: 'research_head' });
    const second = await people.add();
    await pool.query("update departments set head_id = $1 where head_role_key = 'research_head'", [first.id]);
    const waiting = async () =>
      (await query<{ n: number }>("select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'"))[0]?.n;

    // Holds the first appointment open after it took the last place and before it is saved.
    const blocker = await pool.connect();
    await blocker.query('begin');
    await blocker.query("select 1 from departments where head_role_key = 'research_head' for update");
    const one = setRole(first, 'dg').then((answer) => answer.status);
    await vi.waitFor(async () => expect(await waiting()).toBe(1));
    const two = setRole(second, 'dg').then((answer) => answer.status);
    await Promise.race([two, vi.waitFor(async () => expect(await waiting()).toBe(2))]);
    await blocker.query('rollback');
    blocker.release();

    expect([await one, await two]).toEqual([204, 409]);
  });

  it('a head who loses the role leaves the department vacant; its members stay', async () => {
    const head = await people.add({ role: 'research_head' });
    const member = await people.add({ role: 'committee' });
    const [department] = await query<{ id: string }>("select id from departments where head_role_key = 'research_head'");
    await pool.query('update departments set head_id = $2 where id = $1', [department?.id, head.id]);
    await pool.query('insert into department_members (department_id, user_id) values ($1, $2)', [department?.id, member.id]);
    await setRole(head, 'general_member').expect(204);
    const after = await pool.query(
      `select head_id as head, (select count(*)::int from department_members where department_id = d.id) as members
       from departments d where id = $1`,
      [department?.id],
    );
    expect(after.rows[0]).toEqual({ head: null, members: 1 });
    await setRole(member, 'general_member').expect(204);
    expect((await pool.query('select 1 from department_members where user_id = $1', [member.id])).rowCount).toBe(0);
  });
});

describe('role requests', () => {
  const list = async (person: TestPerson) =>
    roleRequestsResponseSchema.parse((await person.call('get', '/role-change-requests').expect(200)).body).data;

  it('go from the HR Head to the MD, and history names both', async () => {
    const hr = await people.add({ role: 'hr_head', name: 'The HR Head' });
    const person = await people.add({ role: 'committee', name: 'Somebody' });
    const ask = (roleKey: string) => hr.call('post', '/role-change-requests', { userId: person.id, roleKey });
    await ask('trainee').expect(201);
    expect(codeOf(await ask('dg').expect(409))).toBe('request_pending');
    expect(await stored(person.id)).toMatchObject({ role: 'committee' });

    const waiting = await list(md);
    expect(waiting).toMatchObject([
      { personName: 'Somebody', currentRole: 'committee', requestedRole: 'trainee', requestedByName: 'The HR Head' },
    ]);
    const decide = (approve: boolean) => md.call('post', `/role-change-requests/${waiting[0]?.id}/decision`, { approve });
    await hr.call('post', `/role-change-requests/${waiting[0]?.id}/decision`, { approve: true }).expect(403);
    await decide(true).expect(204);
    expect(codeOf(await decide(false).expect(409))).toBe('already_decided');
    expect(await stored(person.id)).toMatchObject({ role: 'trainee' });
    expect(await history(person.id)).toEqual([
      { action: 'role_changed', requestedBy: hr.id, actorId: md.id, details: { from: 'committee', to: 'trainee' } },
    ]);
    expect(await list(md)).toEqual([]);
    expect(await list(hr)).toMatchObject([{ status: 'approved' }]);
  });

  it('can ask to remove a role, and a refusal changes nothing', async () => {
    const hr = await people.add({ role: 'hr_head' });
    const person = await people.add({ role: 'committee' });
    await hr.call('post', '/role-change-requests', { userId: person.id, roleKey: 'general_member' }).expect(201);
    const [waiting] = await list(md);
    expect(waiting?.requestedRole).toBe('general_member');
    await md.call('post', `/role-change-requests/${waiting?.id}/decision`, { approve: false }).expect(204);
    expect(await stored(person.id)).toMatchObject({ role: 'committee' });
    expect(await history(person.id)).toMatchObject([{ action: 'role_request_rejected', requestedBy: hr.id, actorId: md.id }]);
  });

  it('cannot name the MD or a person who is not a member', async () => {
    const hr = await people.add({ role: 'hr_head' });
    const person = await wait();
    await hr.call('post', '/role-change-requests', { userId: md.id, roleKey: 'committee' }).expect(403);
    await hr.call('post', '/role-change-requests', { userId: person.id, roleKey: 'committee' }).expect(403);
    await hr.call('post', '/role-change-requests', { userId: person.id, roleKey: 'md' }).expect(422);
  });
});

describe('cards', () => {
  const ask = (person: TestPerson, cardId: number) => person.call('post', '/card-change-requests', { cardId });
  const mine = async (person: TestPerson) =>
    myCardResponseSchema.parse((await person.call('get', '/me/card').expect(200)).body).data;

  it('can be asked for a week after the last change', async () => {
    const early = await people.add({ cardId: 1, cardAgeDays: 6 });
    expect(codeOf(await ask(early, 2).expect(409))).toBe('too_early');
    expect((await mine(early)).requestFrom).not.toBeNull();

    const person = await people.add({ cardId: 1, cardAgeDays: 8 });
    expect(codeOf(await ask(person, 1).expect(409))).toBe('no_change');
    await ask(person, 2).expect(201);
    expect(codeOf(await ask(person, 3).expect(409))).toBe('request_pending');
    expect(await mine(person)).toMatchObject({ cardId: 1, requestFrom: null, lastRequest: { status: 'pending' } });
    expect(await stored(person.id)).toMatchObject({ card: 1 });
  });

  it('change only by decision, which is recorded', async () => {
    const person = await people.add({ cardId: 1, cardAgeDays: 8 });
    await ask(person, 2).expect(201);
    const waiting = cardRequestsResponseSchema.parse((await md.call('get', '/card-change-requests')).body).data;
    const decide = (approve: boolean) =>
      md.call('post', `/card-change-requests/${waiting[0]?.id}/decision`, { approve, remarks: 'Well done' });
    await decide(true).expect(204);
    expect(codeOf(await decide(false).expect(409))).toBe('already_decided');
    expect(await mine(person)).toMatchObject({ cardId: 2, lastRequest: { status: 'approved', remarks: 'Well done' } });
    expect((await mine(person)).requestFrom).not.toBeNull(); // the week starts again
    expect(await history(person.id)).toMatchObject([{ action: 'card_changed', requestedBy: person.id, actorId: md.id }]);
  });

  it('stay the same after a refusal, and the person may ask again', async () => {
    const person = await people.add({ cardId: 1, cardAgeDays: 8 });
    await ask(person, 2).expect(201);
    const waiting = cardRequestsResponseSchema.parse((await md.call('get', '/card-change-requests')).body).data;
    await md.call('post', `/card-change-requests/${waiting[0]?.id}/decision`, { approve: false, remarks: '' }).expect(204);
    expect(await mine(person)).toMatchObject({ cardId: 1, lastRequest: { status: 'rejected', remarks: null } });
    expect(await history(person.id)).toMatchObject([{ action: 'card_request_rejected', requestedBy: person.id }]);
    await ask(person, 2).expect(201);
  });

  it('are given directly by the MD, and by assign_cards only to others', async () => {
    const person = await people.add({ cardId: 1 });
    await md.call('put', `/users/${person.id}/card`, { cardId: 4 }).expect(204);
    await md.call('put', `/users/${md.id}/card`, { cardId: 4 }).expect(204);
    await md.call('put', `/users/${person.id}/card`, { cardId: 999 }).expect(422);
    expect(await stored(person.id)).toMatchObject({ card: 4 });

    const helper = await people.add({ cardId: 1, cardAgeDays: 8, permissions: ['assign_cards'] });
    await helper.call('put', `/users/${helper.id}/card`, { cardId: 4 }).expect(403);
    await helper.call('put', `/users/${md.id}/card`, { cardId: 5 }).expect(403);
    await ask(helper, 4).expect(201);
    const [own] = cardRequestsResponseSchema.parse((await helper.call('get', '/card-change-requests')).body).data;
    await helper.call('post', `/card-change-requests/${own?.id}/decision`, { approve: true, remarks: '' }).expect(403);
  });

  it('can be renamed by the MD', async () => {
    const [before] = await query<{ name: string; description: string | null }>(
      'select name, description from cards where id = 16',
    );
    await md.call('put', '/cards/16', { name: ' ', description: '' }).expect(422);
    await md.call('put', '/cards/16', { name: 'Renamed', description: 'New text' }).expect(204);
    const after = await pool.query('select name, description from cards where id = 16');
    expect(after.rows[0]).toEqual({ name: 'Renamed', description: 'New text' });
    expect((await history('16')).at(-1)).toMatchObject({ action: 'card_edited', details: { from: before?.name, to: 'Renamed' } });
    await pool.query('update cards set name = $1, description = $2 where id = 16', [before?.name, before?.description]);
  });
});

describe('permissions', () => {
  it('work on the next request and are recorded once', async () => {
    const person = await people.add();
    const path = `/users/${person.id}/permissions/approve_users`;
    await person.call('get', '/users?status=pending').expect(403);
    await md.call('put', path).expect(204);
    await md.call('put', path).expect(204);
    await person.call('get', '/users?status=pending').expect(200);
    await md.call('delete', path).expect(204);
    await person.call('get', '/users?status=pending').expect(403);
    expect((await history(person.id)).map((entry) => entry.action)).toEqual(['permission_granted', 'permission_revoked']);
  });

  it('must exist, and never let HR set roles', async () => {
    const hr = await people.add({ role: 'hr_head' });
    await md.call('put', `/users/${hr.id}/permissions/everything`).expect(404);
    expect(codeOf(await md.call('put', `/users/${hr.id}/permissions/assign_roles`).expect(409))).toBe('hr_needs_md');
  });
});

describe('deletion', () => {
  it('is asked for by the person and done by the MD; history keeps no name', async () => {
    const person = await people.add({ name: 'Leaving Person', role: 'committee' });
    await person.call('put', '/me/deletion-request').expect(204);
    const list = peopleResponseSchema.parse((await md.call('get', '/users?deletionRequested=true')).body).data;
    expect(list.map((entry) => entry.id)).toEqual([person.id]);
    expect(overviewResponseSchema.parse((await md.call('get', '/overview')).body).data.deletionRequests).toBe(1);

    await md.call('delete', `/users/${person.id}`).expect(204);
    await person.call('get', '/me').expect(401);
    expect(await stored(person.id)).toBeUndefined();
    expect(await history(person.id)).toEqual([
      { action: 'user_deleted', requestedBy: person.id, actorId: md.id, details: { from: 'committee' } },
    ]);
    const [entry] = historyResponseSchema.parse((await md.call('get', '/audit-log?limit=1')).body).data;
    expect(entry).toMatchObject({ action: 'user_deleted', subjectName: null, requested: true, requestedByName: null, actorName: 'The MD' });
  });

  it('can be withdrawn', async () => {
    const person = await people.add();
    await person.call('put', '/me/deletion-request').expect(204);
    await person.call('delete', '/me/deletion-request').expect(204);
    expect((await person.call('get', '/me/deletion-request')).body).toEqual({ data: { requestedAt: null } });
  });

  it('never reaches the MD account', async () => {
    await md.call('delete', `/users/${md.id}`).expect(403);
    expect(await stored(md.id)).toMatchObject({ role: 'md' });
  });
});

describe('lists', () => {
  it('pages by name without losing or repeating anybody', async () => {
    const tag = randomUUID();
    for (const name of ['bilal', 'Amina', 'Amina', 'Zaid', 'Hamza']) await people.add({ name: `${name} ${tag}` });
    const names: string[] = [];
    let cursor: string | null = null;
    do {
      const path = `/users?search=${tag}&limit=2${cursor ? `&cursor=${cursor}` : ''}`;
      const page = peopleResponseSchema.parse((await md.call('get', path).expect(200)).body);
      names.push(...page.data.map((person) => person.fullName.split(' ')[0] as string));
      cursor = page.meta.nextCursor;
    } while (cursor);
    expect(names).toEqual(['Amina', 'Amina', 'bilal', 'Hamza', 'Zaid']);
  });

  it('filters by role and refuses a broken cursor or size', async () => {
    const person = await people.add({ role: 'trainee' });
    const list = peopleResponseSchema.parse((await md.call('get', '/users?roleKey=trainee')).body).data;
    expect(list.map((entry) => entry.id)).toEqual([person.id]);
    await md.call('get', '/users?cursor=nonsense').expect(400);
    await md.call('get', '/audit-log?cursor=nonsense').expect(400);
    await md.call('get', '/users?limit=101').expect(422);
    await md.call('get', '/users/not-an-id').expect(404);
  });

  it('never show an unconfirmed sign-up', async () => {
    const before = overviewResponseSchema.parse((await md.call('get', '/overview')).body).data.signUps ?? 0;
    const shown = await wait();
    const hidden = await people.add({ status: 'pending', emailVerified: false });
    const ids = peopleResponseSchema
      .parse((await md.call('get', '/users?status=pending&limit=100')).body)
      .data.map((person) => person.id);
    expect(ids).toContain(shown.id);
    expect(ids).not.toContain(hidden.id);
    expect(overviewResponseSchema.parse((await md.call('get', '/overview')).body).data.signUps).toBe(before + 1);
  });

  it('show private details only to those who need them', async () => {
    const person = await people.add({ role: 'committee', cardId: 2 });
    const dg = await people.add({ role: 'dg' });
    const see = async (viewer: TestPerson) =>
      personResponseSchema.parse((await viewer.call('get', `/users/${person.id}`).expect(200)).body).data;
    expect(await see(dg)).toMatchObject({ email: null, permissions: null, deletionRequestedAt: null });
    const full = await see(md);
    expect(full.email).toMatch('@gmail.com');
    expect(full.permissions).toEqual([]);
    await person.call('get', `/users/${dg.id}`).expect(404);
  });

  it('tell each person only about work they can do', async () => {
    const person = await people.add();
    expect(overviewResponseSchema.parse((await person.call('get', '/overview')).body).data).toEqual({
      signUps: null,
      cardRequests: null,
      roleRequests: null,
      deletionRequests: null,
    });
  });

  it('page through history, newest first', async () => {
    const person = await wait();
    await md.call('post', `/users/${person.id}/reject`).expect(204);
    await md.call('post', `/users/${person.id}/approve`, { roleKey: 'committee', cardId: 3 }).expect(204);
    const first = historyResponseSchema.parse((await md.call('get', '/audit-log?limit=1')).body);
    const second = historyResponseSchema.parse(
      (await md.call('get', `/audit-log?limit=1&cursor=${first.meta.nextCursor}`)).body,
    );
    expect([first.data[0]?.action, second.data[0]?.action]).toEqual(['user_approved', 'user_rejected']);
  });
});
