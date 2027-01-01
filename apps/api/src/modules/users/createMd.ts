import type { Db } from '../../db/db';
import { writeAudit } from '../audit/audit.repository';

/**
 * Makes the first MD. That person signs up in the app and confirms the email like everybody else,
 * so no password ever passes through this command. The card asked for at sign-up is confirmed (Q12).
 */
export async function createMd(db: Db, email: string): Promise<void> {
  const md = await db.query("select 1 from users where role_key = 'md'");
  if (md.rowCount) throw new Error('There is already an MD');

  const { rows } = await db.query<{ id: string; card: string | null }>(
    `update users set status = 'approved', role_key = 'md', card_id = requested_card_id,
                      card_changed_at = now(), approved_at = now(), updated_at = now()
     where lower(email) = lower($1) and status = 'pending' and email_verified_at is not null
     returning id, (select name from cards where id = requested_card_id) as card`,
    [email],
  );
  const user = rows[0];
  if (!user) throw new Error('No pending account with a confirmed email was found for this address');
  await writeAudit(db, {
    action: 'user_approved',
    subjectType: 'user',
    subjectId: user.id,
    requestedBy: user.id,
    actorId: null,
    details: { to: 'md', card: user.card },
  });
}
