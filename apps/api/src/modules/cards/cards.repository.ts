import type { CardDecision, CardRequest, EditCard, MyCard } from '@iqamat/contracts';
import type { Db } from '../../db/db';

export async function findActiveCardName(db: Db, cardId: number): Promise<string | null> {
  const { rows } = await db.query<{ name: string }>('select name from cards where id = $1 and is_active', [cardId]);
  return rows[0]?.name ?? null;
}

/** The name before the change, or null for an unknown card. */
export async function saveCardText(db: Db, cardId: string, { name, description }: EditCard): Promise<string | null> {
  const { rows } = await db.query<{ name: string }>(
    `update cards new set name = $2, description = nullif($3, ''), updated_at = now()
     from (select id, name from cards where id = $1 for update) old
     where new.id = old.id
     returning old.name`,
    [cardId, name, description],
  );
  return rows[0]?.name ?? null;
}

export async function saveCard(db: Db, userId: string, cardId: number): Promise<void> {
  await db.query('update users set card_id = $2, card_changed_at = now(), updated_at = now() where id = $1', [
    userId,
    cardId,
  ]);
}

export async function findLastRequest(db: Db, userId: string): Promise<MyCard['lastRequest']> {
  const { rows } = await db.query<NonNullable<MyCard['lastRequest']>>(
    `select c.name as "cardName", r.status, r.remarks
     from card_change_requests r join cards c on c.id = r.requested_card_id
     where r.user_id = $1 order by r.id desc limit 1`,
    [userId],
  );
  return rows[0] ?? null;
}

/** False when the person already has a waiting request. */
export async function saveCardRequest(db: Db, userId: string, cardId: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `insert into card_change_requests (user_id, requested_card_id) values ($1, $2)
     on conflict (user_id) where status = 'pending' do nothing`,
    [userId, cardId],
  );
  return rowCount === 1;
}

export async function listWaitingCardRequests(db: Db): Promise<CardRequest[]> {
  const { rows } = await db.query<CardRequest>(
    `select r.id, u.full_name as "personName", held.name as "currentCard", wanted.name as "requestedCard",
            r.created_at as "createdAt"
     from card_change_requests r
     join users u on u.id = r.user_id
     join cards wanted on wanted.id = r.requested_card_id
     left join cards held on held.id = u.card_id
     where r.status = 'pending' order by r.id limit 100`,
  );
  return rows;
}

export interface CardRequestRow {
  userId: string;
  cardId: number;
  status: string;
}

export async function lockCardRequest(db: Db, id: string): Promise<CardRequestRow | null> {
  const { rows } = await db.query<CardRequestRow>(
    `select user_id as "userId", requested_card_id as "cardId", status
     from card_change_requests where id = $1 for update`,
    [id],
  );
  return rows[0] ?? null;
}

export async function closeCardRequest(db: Db, id: string, decision: CardDecision, decidedBy: string): Promise<void> {
  await db.query(
    `update card_change_requests
     set status = $2, remarks = nullif($3, ''), decided_by = $4, decided_at = now() where id = $1`,
    [id, decision.approve ? 'approved' : 'rejected', decision.remarks, decidedBy],
  );
}
