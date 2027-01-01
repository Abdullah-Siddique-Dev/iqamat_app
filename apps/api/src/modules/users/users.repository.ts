import type { Overview, PermissionKey, PersonSummary, RoleKey, UserStatus } from '@iqamat/contracts';
import type { Db } from '../../db/db';
import type { Actor } from './users.policy';

export interface UserRow {
  id: string;
  fullName: string;
  email: string;
  status: UserStatus;
  roleKey: RoleKey | null;
  cardId: number | null;
  requestedCardId: number | null;
  cardName: string | null;
  cardChangedAt: string | null;
  emailVerified: boolean;
  deletionRequestedAt: string | null;
  createdAt: string;
  permissions: PermissionKey[];
}

const USER = `select u.id, u.full_name as "fullName", u.email, u.status, u.role_key as "roleKey",
    u.card_id as "cardId", u.requested_card_id as "requestedCardId",
    (select name from cards where id = coalesce(u.card_id, u.requested_card_id)) as "cardName",
    u.card_changed_at as "cardChangedAt", u.email_verified_at is not null as "emailVerified",
    u.deletion_requested_at as "deletionRequestedAt", u.created_at as "createdAt",
    array(select permission from user_permissions where user_id = u.id order by permission) as permissions
  from users u where u.id = $1`;

export async function findUser(db: Db, id: string): Promise<UserRow | null> {
  return (await db.query<UserRow>(USER, [id])).rows[0] ?? null;
}

/** For a change that depends on what it reads: nobody else changes this person until the transaction ends. */
export async function lockUser(db: Db, id: string): Promise<UserRow | null> {
  return (await db.query<UserRow>(`${USER} for update of u`, [id])).rows[0] ?? null;
}

export interface PeopleFilter {
  status: UserStatus;
  roleKey?: RoleKey;
  search?: string;
  deletionRequested: boolean;
}
export type PersonRow = PersonSummary & { sortKey: string };

/** By name, one row more than `limit`. People with an unconfirmed email are not shown to anybody. */
export async function listPeople(
  db: Db,
  filter: PeopleFilter,
  after: [name: string, id: string] | null,
  limit: number,
): Promise<PersonRow[]> {
  const { rows } = await db.query<PersonRow>(
    `select u.id, u.full_name as "fullName", u.status, u.role_key as "roleKey", c.name as "cardName",
            lower(u.full_name) as "sortKey"
     from users u left join cards c on c.id = coalesce(u.card_id, u.requested_card_id)
     where u.status = $1 and u.email_verified_at is not null
       and ($2::text is null or u.role_key = $2)
       and ($3::text is null or position(lower($3) in lower(u.full_name)) > 0)
       and (not $4::boolean or u.deletion_requested_at is not null)
       and ($5::text is null or (lower(u.full_name), u.id) > ($5, $6::uuid))
     order by lower(u.full_name), u.id
     limit $7`,
    [
      filter.status,
      filter.roleKey ?? null,
      filter.search ?? null,
      filter.deletionRequested,
      after?.[0] ?? null,
      after?.[1] ?? null,
      limit + 1,
    ],
  );
  return rows;
}

export async function countWaiting(db: Db): Promise<{ [Key in keyof Overview]: number }> {
  const { rows } = await db.query<{ [Key in keyof Overview]: number }>(
    `select
       (select count(*)::int from users where status = 'pending' and email_verified_at is not null) as "signUps",
       (select count(*)::int from card_change_requests where status = 'pending') as "cardRequests",
       (select count(*)::int from role_change_requests where status = 'pending') as "roleRequests",
       (select count(*)::int from users where status = 'approved' and deletion_requested_at is not null) as "deletionRequests"`,
  );
  return rows[0] as { [Key in keyof Overview]: number };
}

/** The role is given separately, by the one function that checks headcounts. */
export async function approveUser(db: Db, userId: string, cardId: number, actorId: string | null): Promise<void> {
  await db.query(
    `update users set status = 'approved', card_id = $2, card_changed_at = now(),
                      approved_by = $3, approved_at = now(), updated_at = now()
     where id = $1`,
    [userId, cardId, actorId],
  );
}

export async function rejectUser(db: Db, userId: string): Promise<void> {
  await db.query("update users set status = 'rejected', updated_at = now() where id = $1", [userId]);
}

export async function deleteUser(db: Db, userId: string): Promise<void> {
  await db.query('delete from users where id = $1', [userId]);
}

/** False when nothing changed. */
export async function grantPermission(db: Db, userId: string, key: PermissionKey, actor: Actor): Promise<boolean> {
  const { rowCount } = await db.query(
    'insert into user_permissions (user_id, permission, granted_by) values ($1, $2, $3) on conflict do nothing',
    [userId, key, actor.id],
  );
  return rowCount === 1;
}

/** False when nothing changed. */
export async function revokePermission(db: Db, userId: string, key: PermissionKey): Promise<boolean> {
  const { rowCount } = await db.query('delete from user_permissions where user_id = $1 and permission = $2', [userId, key]);
  return rowCount === 1;
}

export async function findDeletionRequest(db: Db, userId: string): Promise<string | null> {
  const { rows } = await db.query<{ at: string | null }>('select deletion_requested_at as at from users where id = $1', [
    userId,
  ]);
  return rows[0]?.at ?? null;
}

/** Keeps the time of the first request when it is sent twice. */
export async function saveDeletionRequest(db: Db, userId: string, wanted: boolean): Promise<void> {
  await db.query(
    `update users set deletion_requested_at = case when $2 then coalesce(deletion_requested_at, now()) end, updated_at = now()
     where id = $1`,
    [userId, wanted],
  );
}
