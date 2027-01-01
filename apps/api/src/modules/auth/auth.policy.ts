import type { Me } from '@iqamat/contracts';

/** Everything except their own status and sign-out is closed until the MD approves a person and gives a role. */
export const canUseApp = (actor: Pick<Me, 'status' | 'roleKey'>): boolean =>
  actor.status === 'approved' && actor.roleKey !== null;
