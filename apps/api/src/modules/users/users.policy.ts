import type { Abilities, Me, PermissionKey, Person, RoleKey, UserStatus } from '@iqamat/contracts';

/** The signed-in person, as read from the database for this request. */
export interface Actor {
  id: string;
  email: string;
  fullName: string;
  status: UserStatus;
  roleKey: RoleKey | null;
  permissions: PermissionKey[];
}
/** The person something is done to. */
export type Target = Pick<Actor, 'id' | 'status' | 'roleKey'>;

/** Everything except their own status and sign-out is closed until the MD approves a person and gives a role. */
export const canUseApp = (actor: Actor): boolean => actor.status === 'approved' && actor.roleKey !== null;

const hasRole = (actor: Actor, ...roles: RoleKey[]): boolean =>
  canUseApp(actor) && roles.includes(actor.roleKey as RoleKey);
const hasPermission = (actor: Actor, permission: PermissionKey): boolean =>
  canUseApp(actor) && actor.permissions.includes(permission);

const isMd = (actor: Actor): boolean => hasRole(actor, 'md');
export const isHr = (roleKey: RoleKey | null): boolean => roleKey === 'hr_head' || roleKey === 'hr_member';

// General powers (prd.md §5)
export const canDecideSignUps = (actor: Actor): boolean => isMd(actor) || hasPermission(actor, 'approve_users');
/** HR never changes a role without the MD, whatever extra authority HR people hold (F3). */
export const canSetRoles = (actor: Actor): boolean =>
  isMd(actor) || (hasPermission(actor, 'assign_roles') && !isHr(actor.roleKey));
export const canSetCards = (actor: Actor): boolean => isMd(actor) || hasPermission(actor, 'assign_cards');
export const canListMembers = (actor: Actor): boolean =>
  hasRole(actor, 'md', 'dg', 'hr_head') ||
  hasPermission(actor, 'view_all_members') ||
  canSetRoles(actor) ||
  canSetCards(actor);
export const canRequestRoleChanges = (actor: Actor): boolean => hasRole(actor, 'hr_head');
export const canDecideRoleRequests = isMd;
export const canRenameCards = isMd;
export const canViewHistory = isMd;
export const canSetPermissions = isMd;
export const canDeleteUsers = isMd;

// The same powers, aimed at one person
const isOther = (actor: Actor, target: Target): boolean => actor.id !== target.id;
const isMember = (target: Target): boolean => target.status === 'approved';
const isNotMd = (target: Target): boolean => target.roleKey !== 'md';

export const canDecideSignUpOf = (actor: Actor, target: Target): boolean =>
  canDecideSignUps(actor) && !isMember(target);
/** Nobody changes their own role, and the MD role never changes in the app (F2). */
export const canSetRoleOf = (actor: Actor, target: Target): boolean =>
  canSetRoles(actor) && isMember(target) && isNotMd(target) && isOther(actor, target);
export const canRequestRoleOf = (actor: Actor, target: Target): boolean =>
  canRequestRoleChanges(actor) && isMember(target) && isNotMd(target);
/** Only the MD may change the MD's card or their own. */
export const canSetCardOf = (actor: Actor, target: Target): boolean =>
  isMember(target) && (isMd(actor) || (canSetCards(actor) && isNotMd(target) && isOther(actor, target)));
export const canSetPermissionsOf = (actor: Actor, target: Target): boolean =>
  canSetPermissions(actor) && isMember(target) && isNotMd(target);
export const canDeleteUser = (actor: Actor, target: Target): boolean => canDeleteUsers(actor) && isNotMd(target);
export const canView = (actor: Actor, target: Target): boolean =>
  isMember(target) ? canListMembers(actor) : canDecideSignUps(actor);

/** The MD account cannot be removed (F2), so the MD cannot ask for it either. */
export const canRequestOwnDeletion = (actor: Actor): boolean => canUseApp(actor) && !isMd(actor);

export const abilitiesOf = (actor: Actor): Abilities => ({
  listMembers: canListMembers(actor),
  decideSignUps: canDecideSignUps(actor),
  setRoles: canSetRoles(actor),
  setCards: canSetCards(actor),
  requestRoleChanges: canRequestRoleChanges(actor),
  decideRoleRequests: canDecideRoleRequests(actor),
  renameCards: canRenameCards(actor),
  viewHistory: canViewHistory(actor),
  deleteUsers: canDeleteUsers(actor),
});

export const abilitiesOn = (actor: Actor, target: Target): Person['can'] => ({
  decideSignUp: canDecideSignUpOf(actor, target),
  setRole: canSetRoleOf(actor, target),
  requestRole: canRequestRoleOf(actor, target),
  setCard: canSetCardOf(actor, target),
  setPermissions: canSetPermissionsOf(actor, target),
  delete: canDeleteUser(actor, target),
});

export const toMe = (actor: Actor): Me => ({
  id: actor.id,
  email: actor.email,
  fullName: actor.fullName,
  status: actor.status,
  roleKey: actor.roleKey,
  can: abilitiesOf(actor),
});
