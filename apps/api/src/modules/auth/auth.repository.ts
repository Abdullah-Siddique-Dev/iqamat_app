import type { CardOption } from '@iqamat/contracts';
import type { Db } from '../../db/db';
import type { Actor } from '../users/users.policy';
import type { CodePurpose } from './codes';
import { REFRESH_DAYS } from './tokens';

const ACTOR_COLUMNS = `u.id, u.email, u.full_name as "fullName", u.status, u.role_key as "roleKey",
  array(select p.permission from user_permissions p where p.user_id = u.id) as permissions`;

export interface Account extends Actor {
  emailVerified: boolean;
  passwordHash: string | null;
}

export async function findAccount(db: Db, email: string): Promise<Account | null> {
  const { rows } = await db.query<Account>(
    `select ${ACTOR_COLUMNS}, u.email_verified_at is not null as "emailVerified", c.password_hash as "passwordHash"
     from users u left join user_credentials c on c.user_id = u.id
     where lower(u.email) = lower($1)`,
    [email],
  );
  return rows[0] ?? null;
}

/** The person behind an access token, if that session still has a live refresh token. */
export async function findSessionUser(db: Db, userId: string, sessionId: string): Promise<Actor | null> {
  const { rows } = await db.query<Actor>(
    `select ${ACTOR_COLUMNS} from users u
     where u.id = $1 and exists (
       select 1 from refresh_tokens t
       where t.family_id = $2 and t.user_id = u.id
         and t.used_at is null and t.revoked_at is null and t.expires_at > now())`,
    [userId, sessionId],
  );
  return rows[0] ?? null;
}

export async function listCardOptions(db: Db): Promise<CardOption[]> {
  const { rows } = await db.query<CardOption>(
    'select id, tier, level, name, description from cards where is_active order by id',
  );
  return rows;
}

export async function isActiveCard(db: Db, cardId: number): Promise<boolean> {
  const { rows } = await db.query<{ found: boolean }>(
    'select exists (select 1 from cards where id = $1 and is_active) as found',
    [cardId],
  );
  return rows[0]?.found ?? false;
}

/**
 * Creates the person, or replaces an earlier sign-up whose email was never confirmed.
 * Null when the email belongs to a confirmed account, which is left untouched.
 */
export async function saveSignUp(
  db: Db,
  input: { email: string; fullName: string; requestedCardId: number },
): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `insert into users (email, full_name, requested_card_id) values ($1, $2, $3)
     on conflict (lower(email)) do update
       set full_name = excluded.full_name, requested_card_id = excluded.requested_card_id, updated_at = now()
       where users.email_verified_at is null
     returning id`,
    [input.email, input.fullName, input.requestedCardId],
  );
  return rows[0]?.id ?? null;
}

export async function savePassword(db: Db, userId: string, passwordHash: string): Promise<void> {
  await db.query(
    `insert into user_credentials (user_id, password_hash) values ($1, $2)
     on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now()`,
    [userId, passwordHash],
  );
}

export async function confirmEmail(db: Db, userId: string): Promise<void> {
  await db.query(
    `update users set email_verified_at = now(), updated_at = now() where id = $1 and email_verified_at is null`,
    [userId],
  );
}

export async function wasCodeSentLately(db: Db, userId: string, purpose: CodePurpose): Promise<boolean> {
  const { rows } = await db.query<{ found: boolean }>(
    `select exists (
       select 1 from email_tokens
       where user_id = $1 and purpose = $2 and used_at is null and created_at > now() - interval '1 minute') as found`,
    [userId, purpose],
  );
  return rows[0]?.found ?? false;
}

/** Saves a new code. Older codes of the same kind stop working. */
export async function saveCode(
  db: Db,
  input: { userId: string; purpose: CodePurpose; hash: Buffer; minutes: number },
): Promise<void> {
  await db.query('update email_tokens set used_at = now() where user_id = $1 and purpose = $2 and used_at is null', [
    input.userId,
    input.purpose,
  ]);
  await db.query(
    `insert into email_tokens (user_id, purpose, token_hash, expires_at)
     values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [input.userId, input.purpose, input.hash, input.minutes],
  );
}

/** True once per code: the update itself is the check, so two requests cannot both win. */
export async function useCode(db: Db, userId: string, purpose: CodePurpose, hash: Buffer): Promise<boolean> {
  const { rowCount } = await db.query(
    `update email_tokens set used_at = now()
     where user_id = $1 and purpose = $2 and token_hash = $3 and used_at is null and expires_at > now()`,
    [userId, purpose, hash],
  );
  return rowCount === 1;
}

export async function saveRefreshToken(
  db: Db,
  input: { id: string; userId: string; familyId: string; hash: Buffer },
): Promise<void> {
  await db.query(
    `insert into refresh_tokens (id, user_id, family_id, token_hash, expires_at)
     values ($1, $2, $3, $4, now() + make_interval(days => $5))`,
    [input.id, input.userId, input.familyId, input.hash, REFRESH_DAYS],
  );
}

export interface RefreshTokenRow {
  id: string;
  userId: string;
  familyId: string;
  used: boolean;
  live: boolean;
}

export async function lockRefreshToken(db: Db, hash: Buffer): Promise<RefreshTokenRow | null> {
  const { rows } = await db.query<RefreshTokenRow>(
    `select id, user_id as "userId", family_id as "familyId", used_at is not null as used,
            revoked_at is null and expires_at > now() as live
     from refresh_tokens where token_hash = $1 for update`,
    [hash],
  );
  return rows[0] ?? null;
}

export async function markRefreshTokenUsed(db: Db, id: string): Promise<void> {
  await db.query('update refresh_tokens set used_at = now() where id = $1', [id]);
}

export async function revokeSession(db: Db, familyId: string): Promise<void> {
  await db.query('update refresh_tokens set revoked_at = now() where family_id = $1 and revoked_at is null', [familyId]);
}

export async function revokeSessionOfToken(db: Db, hash: Buffer): Promise<void> {
  await db.query(
    `update refresh_tokens set revoked_at = now()
     where revoked_at is null and family_id = (select family_id from refresh_tokens where token_hash = $1)`,
    [hash],
  );
}

export async function revokeAllSessions(db: Db, userId: string): Promise<void> {
  await db.query('update refresh_tokens set revoked_at = now() where user_id = $1 and revoked_at is null', [userId]);
}
