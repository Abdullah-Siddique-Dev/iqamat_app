import type { HistoryAction, HistoryDetails, HistoryEntry } from '@iqamat/contracts';
import type { Db } from '../../db/db';

export interface AuditEntry {
  action: HistoryAction;
  subjectType: 'user' | 'card';
  subjectId: string;
  /** Null for a command on the server. */
  actorId: string | null;
  requestedBy?: string | null;
  details?: HistoryDetails;
}

/** Call it in the transaction of the change, so neither exists without the other. */
export async function writeAudit(db: Db, entry: AuditEntry): Promise<void> {
  await db.query(
    `insert into audit_log (action, subject_type, subject_id, requested_by, actor_id, details)
     values ($1, $2, $3, $4, $5, $6)`,
    [entry.action, entry.subjectType, entry.subjectId, entry.requestedBy ?? null, entry.actorId, entry.details ?? {}],
  );
}

/** Newest first, one row more than `limit`. */
export async function listAudit(db: Db, before: string | null, limit: number): Promise<HistoryEntry[]> {
  const { rows } = await db.query<HistoryEntry>(
    `select a.id, a.action, a.details, a.created_at as "createdAt",
            case a.subject_type
              when 'user' then (select full_name from users where id = a.subject_id::uuid)
              when 'card' then (select name from cards where id = a.subject_id::smallint)
            end as "subjectName",
            a.requested_by is not null as requested,
            (select full_name from users where id = a.requested_by) as "requestedByName",
            (select full_name from users where id = a.actor_id) as "actorName"
     from audit_log a
     where $1::bigint is null or a.id < $1
     order by a.id desc
     limit $2`,
    [before, limit + 1],
  );
  return rows;
}
