import type { RoleKey, RoleRequest } from '@iqamat/contracts';
import type { Db } from '../../db/db';

/** Waits for anybody else who is filling the same role, so two people cannot take the last place. */
export async function countHoldersLocked(db: Db, roleKey: RoleKey): Promise<number> {
  await db.query("select pg_advisory_xact_lock(hashtext('role:' || $1))", [roleKey]);
  const { rows } = await db.query<{ n: number }>('select count(*)::int as n from users where role_key = $1', [roleKey]);
  return rows[0]?.n ?? 0;
}

export async function saveRole(db: Db, userId: string, roleKey: RoleKey): Promise<void> {
  await db.query('update users set role_key = $2, updated_at = now() where id = $1', [userId, roleKey]);
}

/** Head, Trainee and member places belong to the role. A head's members stay (C15). */
export async function leaveDepartments(db: Db, userId: string): Promise<void> {
  await db.query('update departments set head_id = null, updated_at = now() where head_id = $1', [userId]);
  await db.query('update departments set trainee_id = null, updated_at = now() where trainee_id = $1', [userId]);
  await db.query('delete from department_members where user_id = $1', [userId]);
}

/** False when a request for this person is already waiting. */
export async function saveRoleRequest(
  db: Db,
  input: { userId: string; roleKey: RoleKey; requestedBy: string },
): Promise<boolean> {
  const { rowCount } = await db.query(
    `insert into role_change_requests (target_user_id, kind, requested_role, requested_by)
     values ($1, case when $2 = 'general_member' then 'remove' else 'change' end, nullif($2, 'general_member'), $3)
     on conflict (target_user_id) where status = 'pending' do nothing`,
    [input.userId, input.roleKey, input.requestedBy],
  );
  return rowCount === 1;
}

const LIST = `select r.id, u.full_name as "personName", u.role_key as "currentRole",
    coalesce(r.requested_role, 'general_member') as "requestedRole",
    by.full_name as "requestedByName", r.status, r.created_at as "createdAt"
  from role_change_requests r
  join users u on u.id = r.target_user_id
  left join users by on by.id = r.requested_by`;

export async function listWaitingRoleRequests(db: Db): Promise<RoleRequest[]> {
  const { rows } = await db.query<RoleRequest>(`${LIST} where r.status = 'pending' order by r.id limit 100`);
  return rows;
}

export async function listRoleRequestsBy(db: Db, userId: string): Promise<RoleRequest[]> {
  const { rows } = await db.query<RoleRequest>(`${LIST} where r.requested_by = $1 order by r.id desc limit 50`, [userId]);
  return rows;
}

export interface RoleRequestRow {
  userId: string;
  requestedRole: RoleKey;
  requestedBy: string | null;
  status: string;
}

export async function lockRoleRequest(db: Db, id: string): Promise<RoleRequestRow | null> {
  const { rows } = await db.query<RoleRequestRow>(
    `select target_user_id as "userId", coalesce(requested_role, 'general_member') as "requestedRole",
            requested_by as "requestedBy", status
     from role_change_requests where id = $1 for update`,
    [id],
  );
  return rows[0] ?? null;
}

export async function closeRoleRequest(db: Db, id: string, approved: boolean, decidedBy: string): Promise<void> {
  await db.query('update role_change_requests set status = $2, decided_by = $3, decided_at = now() where id = $1', [
    id,
    approved ? 'approved' : 'rejected',
    decidedBy,
  ]);
}
