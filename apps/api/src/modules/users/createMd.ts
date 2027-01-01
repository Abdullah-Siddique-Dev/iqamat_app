import type { Db } from '../../db/db';

/**
 * Makes the first MD. That person signs up in the app and confirms the email like everybody else,
 * so no password ever passes through this command.
 */
export async function createMd(db: Db, email: string): Promise<void> {
  const md = await db.query("select 1 from users where role_key = 'md'");
  if (md.rowCount) throw new Error('There is already an MD');

  const { rowCount } = await db.query(
    `update users set status = 'approved', role_key = 'md', approved_at = now(), updated_at = now()
     where lower(email) = lower($1) and status = 'pending' and email_verified_at is not null`,
    [email],
  );
  if (rowCount !== 1) throw new Error('No pending account with a confirmed email was found for this address');
}
