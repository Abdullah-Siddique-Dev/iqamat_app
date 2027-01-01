import type { AssignableRole, RoleKey, RoleRequest, RoleRequestInput } from '@iqamat/contracts';
import type { Db } from '../../db/db';
import type { Pool } from '../../db/pool';
import { withTx } from '../../db/tx';
import { AppError, forbidden, notFound } from '../../http/errors';
import { writeAudit } from '../audit/audit.repository';
import {
  type Actor,
  canDecideRoleRequests,
  canRequestRoleChanges,
  canRequestRoleOf,
  canSetRoleOf,
  canSetRoles,
} from '../users/users.policy';
import { lockUser } from '../users/users.repository';
import * as repo from './roles.repository';

/** Fixed headcounts (prd.md §3). One Trainee or head per department is a matter of the department. */
const PLACES: Partial<Record<RoleKey, number>> = { research_head: 1, it_head: 1, hr_head: 1, dg: 2, md: 1 };

const noChange = () => new AppError(409, 'no_change', 'The person already has this role');

/** Gives the role if a place is free. Every way to a role goes through here. */
export async function takeRole(db: Db, userId: string, roleKey: RoleKey): Promise<void> {
  const places = PLACES[roleKey];
  if (places !== undefined && (await repo.countHoldersLocked(db, roleKey)) >= places) {
    throw new AppError(409, 'role_taken', 'Every place of this role is taken');
  }
  await repo.saveRole(db, userId, roleKey);
}

export function createRolesService(pool: Pool) {
  async function change(
    tx: Db,
    target: { id: string; roleKey: RoleKey | null },
    roleKey: RoleKey,
    by: { actorId: string; requestedBy?: string | null },
  ): Promise<void> {
    await takeRole(tx, target.id, roleKey);
    await repo.leaveDepartments(tx, target.id);
    await writeAudit(tx, {
      action: 'role_changed',
      subjectType: 'user',
      subjectId: target.id,
      ...by,
      details: { from: target.roleKey, to: roleKey },
    });
  }

  return {
    async setRole(actor: Actor, userId: string, roleKey: AssignableRole): Promise<void> {
      if (!canSetRoles(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await lockUser(tx, userId);
        if (!target) throw notFound();
        if (!canSetRoleOf(actor, target)) throw forbidden();
        if (target.roleKey === roleKey) throw noChange();
        await change(tx, target, roleKey, { actorId: actor.id });
      });
    },

    async request(actor: Actor, { userId, roleKey }: RoleRequestInput): Promise<void> {
      if (!canRequestRoleChanges(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const target = await lockUser(tx, userId);
        if (!target) throw notFound();
        if (!canRequestRoleOf(actor, target)) throw forbidden();
        if (target.roleKey === roleKey) throw noChange();
        if (!(await repo.saveRoleRequest(tx, { userId, roleKey, requestedBy: actor.id }))) {
          throw new AppError(409, 'request_pending', 'A request for this person is already waiting');
        }
      });
    },

    /** The MD sees what waits for a decision; the HR Head sees what became of their requests. */
    async list(actor: Actor): Promise<RoleRequest[]> {
      if (canDecideRoleRequests(actor)) return repo.listWaitingRoleRequests(pool);
      if (canRequestRoleChanges(actor)) return repo.listRoleRequestsBy(pool, actor.id);
      throw forbidden();
    },

    async decide(actor: Actor, requestId: string, approve: boolean): Promise<void> {
      if (!canDecideRoleRequests(actor)) throw forbidden();
      await withTx(pool, async (tx) => {
        const request = await repo.lockRoleRequest(tx, requestId);
        if (!request) throw notFound();
        if (request.status !== 'pending') throw new AppError(409, 'already_decided', 'This request is already decided');
        const target = await lockUser(tx, request.userId);
        if (!target) throw notFound();
        const by = { actorId: actor.id, requestedBy: request.requestedBy };
        if (!approve) {
          await writeAudit(tx, {
            action: 'role_request_rejected',
            subjectType: 'user',
            subjectId: target.id,
            ...by,
            details: { from: target.roleKey, to: request.requestedRole },
          });
        } else if (target.roleKey !== request.requestedRole) {
          if (!canSetRoleOf(actor, target)) throw forbidden();
          await change(tx, target, request.requestedRole, by);
        }
        await repo.closeRoleRequest(tx, requestId, approve, actor.id);
      });
    },
  };
}
export type RolesService = ReturnType<typeof createRolesService>;
