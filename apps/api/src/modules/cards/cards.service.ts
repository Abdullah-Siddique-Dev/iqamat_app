import type { CardDecision, CardRequest, EditCard, MyCard } from '@iqamat/contracts';
import type { Db } from '../../db/db';
import type { Pool } from '../../db/pool';
import { withTx } from '../../db/tx';
import { AppError, forbidden, notFound } from '../../http/errors';
import { writeAudit } from '../audit/audit.repository';
import { type Actor, canRenameCards, canSetCardOf, canSetCards } from '../users/users.policy';
import { findUser, lockUser } from '../users/users.repository';
import * as repo from './cards.repository';

/** CD4: another card can be asked for one week after the last change. */
const WAIT_MS = 7 * 24 * 60 * 60 * 1000;

const noChange = () => new AppError(409, 'no_change', 'The person already has this card');

/** When a new request is allowed, or null for now. */
function requestFrom(cardChangedAt: string | null): string | null {
  if (!cardChangedAt) return null;
  const from = new Date(Date.parse(cardChangedAt) + WAIT_MS);
  return from > new Date() ? from.toISOString() : null;
}

/** The name of a card that can be given. */
export async function requireActiveCard(db: Db, cardId: number): Promise<string> {
  const name = await repo.findActiveCardName(db, cardId);
  if (name) return name;
  throw new AppError(422, 'validation_failed', 'Some fields are not valid', [
    { path: 'cardId', message: 'card_unavailable' },
  ]);
}

export function createCardsService(pool: Pool) {
  return {
    async mine(actor: Actor): Promise<MyCard> {
      const user = await findUser(pool, actor.id);
      if (!user) throw notFound();
      return {
        cardId: user.cardId,
        cardName: user.cardName,
        requestFrom: requestFrom(user.cardChangedAt),
        lastRequest: await repo.findLastRequest(pool, actor.id),
      };
    },

    async request(actor: Actor, cardId: number): Promise<void> {
      await withTx(pool, async (tx) => {
        const user = await lockUser(tx, actor.id);
        if (!user) throw notFound();
        await requireActiveCard(tx, cardId);
        if (user.cardId === cardId) throw noChange();
        if (requestFrom(user.cardChangedAt)) throw new AppError(409, 'too_early', 'One week has not passed yet');
        if (!(await repo.saveCardRequest(tx, actor.id, cardId))) {
          throw new AppError(409, 'request_pending', 'A request is already waiting');
        }
      });
    },

    async listRequests(actor: Actor): Promise<CardRequest[]> {
      if (!canSetCards(actor)) throw forbidden();
      return repo.listWaitingCardRequests(pool);
    },

    async decide(actor: Actor, requestId: string, decision: CardDecision): Promise<void> {
      if (!canSetCards(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const request = await repo.lockCardRequest(tx, requestId);
        if (!request) throw notFound();
        if (request.status !== 'pending') throw new AppError(409, 'already_decided', 'This request is already decided');
        const target = await lockUser(tx, request.userId);
        if (!target) throw notFound();
        if (!canSetCardOf(actor, target)) throw forbidden();
        const to = await requireActiveCard(tx, request.cardId);
        if (decision.approve) await repo.saveCard(tx, target.id, request.cardId);
        await repo.closeCardRequest(tx, requestId, decision, actor.id);
        await writeAudit(tx, {
          action: decision.approve ? 'card_changed' : 'card_request_rejected',
          subjectType: 'user',
          subjectId: target.id,
          requestedBy: target.id,
          actorId: actor.id,
          details: { from: target.cardId === null ? null : target.cardName, to },
        });
      });
    },

    async setCard(actor: Actor, userId: string, cardId: number): Promise<void> {
      if (!canSetCards(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await lockUser(tx, userId);
        if (!target) throw notFound();
        if (!canSetCardOf(actor, target)) throw forbidden();
        if (target.cardId === cardId) throw noChange();
        const to = await requireActiveCard(tx, cardId);
        await repo.saveCard(tx, userId, cardId);
        await writeAudit(tx, {
          action: 'card_changed',
          subjectType: 'user',
          subjectId: userId,
          actorId: actor.id,
          details: { from: target.cardId === null ? null : target.cardName, to },
        });
      });
    },

    async edit(actor: Actor, cardId: string, text: EditCard): Promise<void> {
      if (!canRenameCards(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const from = await repo.saveCardText(tx, cardId, text);
        if (from === null) throw notFound();
        await writeAudit(tx, {
          action: 'card_edited',
          subjectType: 'card',
          subjectId: cardId,
          actorId: actor.id,
          details: { from, to: text.name },
        });
      });
    },
  };
}
export type CardsService = ReturnType<typeof createCardsService>;
