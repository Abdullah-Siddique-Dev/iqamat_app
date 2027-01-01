import type { ApproveUser, Overview, PermissionKey, Person, PersonSummary } from '@iqamat/contracts';
import { z } from 'zod';
import type { Pool } from '../../db/pool';
import { withTx } from '../../db/tx';
import { AppError, forbidden, notFound } from '../../http/errors';
import { type Page, type PageQuery, readCursor, toPage } from '../../http/pages';
import { writeAudit } from '../audit/audit.repository';
import { requireActiveCard } from '../cards/cards.service';
import { takeRole } from '../roles/roles.service';
import {
  abilitiesOn,
  type Actor,
  canDecideRoleRequests,
  canDecideSignUpOf,
  canDecideSignUps,
  canDeleteUser,
  canDeleteUsers,
  canListMembers,
  canRequestOwnDeletion,
  canSetCards,
  canSetPermissions,
  canSetPermissionsOf,
  canSetRoles,
  canView,
  isHr,
} from './users.policy';
import * as repo from './users.repository';

const cursorSchema = z.tuple([z.string(), z.uuid()]);

export function createUsersService(pool: Pool) {
  return {
    async overview(actor: Actor): Promise<Overview> {
      const waiting = await repo.countWaiting(pool);
      return {
        signUps: canDecideSignUps(actor) ? waiting.signUps : null,
        cardRequests: canSetCards(actor) ? waiting.cardRequests : null,
        roleRequests: canDecideRoleRequests(actor) ? waiting.roleRequests : null,
        deletionRequests: canDeleteUsers(actor) ? waiting.deletionRequests : null,
      };
    },

    async list(actor: Actor, filter: repo.PeopleFilter, { cursor, limit }: PageQuery): Promise<Page<PersonSummary>> {
      if (!(filter.status === 'approved' ? canListMembers(actor) : canDecideSignUps(actor))) throw forbidden();
      if (filter.deletionRequested && !canDeleteUsers(actor)) throw forbidden();
      const rows = await repo.listPeople(pool, filter, readCursor(cursor, cursorSchema), limit);
      return toPage(
        rows,
        limit,
        (row) => [row.sortKey, row.id],
        ({ id, fullName, status, roleKey, cardName }) => ({ id, fullName, status, roleKey, cardName }),
      );
    },

    async get(actor: Actor, userId: string): Promise<Person> {
      const user = await repo.findUser(pool, userId);
      if (!user?.emailVerified || !canView(actor, user)) throw notFound();
      return {
        id: user.id,
        fullName: user.fullName,
        status: user.status,
        roleKey: user.roleKey,
        cardName: user.cardName,
        cardId: user.cardId,
        requestedCardId: user.requestedCardId,
        createdAt: user.createdAt,
        email: canDecideSignUps(actor) ? user.email : null,
        permissions: canSetPermissions(actor) ? user.permissions : null,
        deletionRequestedAt: canDeleteUsers(actor) ? user.deletionRequestedAt : null,
        can: abilitiesOn(actor, user),
      };
    },

    /** Also brings back a rejected person. */
    async approve(actor: Actor, userId: string, { roleKey, cardId }: ApproveUser): Promise<void> {
      if (!canDecideSignUps(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await repo.lockUser(tx, userId);
        if (!target?.emailVerified) throw notFound();
        if (!canDecideSignUpOf(actor, target)) throw new AppError(409, 'already_decided', 'Already approved');
        if (roleKey !== 'general_member' && !canSetRoles(actor)) throw forbidden();
        if (cardId !== target.requestedCardId && !canSetCards(actor)) throw forbidden();
        const card = await requireActiveCard(tx, cardId);
        await takeRole(tx, userId, roleKey);
        await repo.approveUser(tx, userId, cardId, actor.id);
        await writeAudit(tx, {
          action: 'user_approved',
          subjectType: 'user',
          subjectId: userId,
          requestedBy: userId,
          actorId: actor.id,
          details: { to: roleKey, card },
        });
      });
    },

    async reject(actor: Actor, userId: string): Promise<void> {
      if (!canDecideSignUps(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await repo.lockUser(tx, userId);
        if (!target?.emailVerified) throw notFound();
        if (target.status !== 'pending') throw new AppError(409, 'already_decided', 'Already decided');
        await repo.rejectUser(tx, userId);
        await writeAudit(tx, {
          action: 'user_rejected',
          subjectType: 'user',
          subjectId: userId,
          requestedBy: userId,
          actorId: actor.id,
        });
      });
    },

    async setPermission(actor: Actor, userId: string, key: PermissionKey, granted: boolean): Promise<void> {
      if (!canSetPermissions(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await repo.lockUser(tx, userId);
        if (!target) throw notFound();
        if (!canSetPermissionsOf(actor, target)) throw forbidden();
        if (granted && key === 'assign_roles' && isHr(target.roleKey)) {
          throw new AppError(409, 'hr_needs_md', 'Role changes by HR always need the MD');
        }
        const changed = granted
          ? await repo.grantPermission(tx, userId, key, actor)
          : await repo.revokePermission(tx, userId, key);
        if (!changed) return;
        await writeAudit(tx, {
          action: granted ? 'permission_granted' : 'permission_revoked',
          subjectType: 'user',
          subjectId: userId,
          actorId: actor.id,
          details: { to: key },
        });
      });
    },

    /** Removes the person and everything personal. History keeps the event without the name. */
    async delete(actor: Actor, userId: string): Promise<void> {
      if (!canDeleteUsers(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await repo.lockUser(tx, userId);
        if (!target) throw notFound();
        if (!canDeleteUser(actor, target)) throw forbidden();
        await repo.deleteUser(tx, userId);
        await writeAudit(tx, {
          action: 'user_deleted',
          subjectType: 'user',
          subjectId: userId,
          requestedBy: target.deletionRequestedAt ? userId : null,
          actorId: actor.id,
          details: { from: target.roleKey },
        });
      });
    },

    deletionRequestedAt: (actor: Actor): Promise<string | null> => repo.findDeletionRequest(pool, actor.id),

    async requestDeletion(actor: Actor, wanted: boolean): Promise<void> {
      if (!canRequestOwnDeletion(actor)) throw forbidden();
      await repo.saveDeletionRequest(pool, actor.id, wanted);
    },
  };
}
export type UsersService = ReturnType<typeof createUsersService>;
