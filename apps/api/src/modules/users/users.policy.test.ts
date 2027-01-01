import { type Abilities, type PermissionKey, PERMISSION_KEYS, ROLE_KEYS, type RoleKey } from '@iqamat/contracts';
import { describe, expect, it } from 'vitest';
import { abilitiesOf, abilitiesOn, type Actor, canRequestOwnDeletion, canUseApp, canView, type Target } from './users.policy';

const actor = (roleKey: RoleKey | null, changes: Partial<Actor> = {}): Actor => ({
  id: 'actor',
  email: 'a@gmail.com',
  fullName: 'Actor',
  status: 'approved',
  roleKey,
  permissions: [],
  ...changes,
});
const target = (roleKey: RoleKey | null, changes: Partial<Target> = {}): Target => ({
  id: 'target',
  status: 'approved',
  roleKey,
  ...changes,
});
const allowed = <T extends object>(abilities: T) =>
  Object.entries(abilities)
    .filter(([, value]) => value)
    .map(([key]) => key)
    .sort();

// prd.md §5. Everything not listed is denied.
const POWERS: Record<RoleKey, (keyof Abilities)[]> = {
  general_member: [],
  committee: [],
  hr_member: [],
  trainee: [],
  representative: [],
  research_head: [],
  it_head: [],
  hr_head: ['listMembers', 'requestRoleChanges'],
  department_head: [],
  dg: ['listMembers'],
  md: [
    'decideRoleRequests',
    'decideSignUps',
    'deleteUsers',
    'listMembers',
    'renameCards',
    'setCards',
    'setRoles',
    'viewHistory',
  ],
};

describe('powers of a role', () => {
  it.each(ROLE_KEYS)('%s has exactly the listed powers', (role) => {
    expect(canUseApp(actor(role))).toBe(true);
    expect(allowed(abilitiesOf(actor(role)))).toEqual(POWERS[role]);
  });

  it.each(['pending', 'rejected'] as const)('%s has none, whatever role or permission is stored', (status) => {
    for (const role of [...ROLE_KEYS, null]) {
      const person = actor(role, { status, permissions: [...PERMISSION_KEYS] });
      expect(canUseApp(person)).toBe(false);
      expect(allowed(abilitiesOf(person))).toEqual([]);
      expect(allowed(abilitiesOn(person, target('committee')))).toEqual([]);
      expect(canRequestOwnDeletion(person)).toBe(false);
    }
  });

  it('an approved person without a role has none', () => {
    expect(canUseApp(actor(null))).toBe(false);
  });
});

describe('extra permissions', () => {
  const GIVES: Record<PermissionKey, (keyof Abilities)[]> = {
    approve_users: ['decideSignUps'],
    assign_roles: ['listMembers', 'setRoles'],
    assign_cards: ['listMembers', 'setCards'],
    view_all_members: ['listMembers'],
    assign_card_tasks: [], // Phase 7
    generate_reports: [], // Phase 11
  };
  it.each(PERMISSION_KEYS)('%s gives only its own power', (permission) => {
    expect(allowed(abilitiesOf(actor('committee', { permissions: [permission] })))).toEqual(GIVES[permission]);
  });

  it.each(['hr_head', 'hr_member'] as const)('%s never sets a role without the MD', (role) => {
    const person = actor(role, { permissions: ['assign_roles'] });
    expect(abilitiesOf(person).setRoles).toBe(false);
    expect(abilitiesOn(person, target('committee')).setRole).toBe(false);
  });
});

describe('powers over one person', () => {
  const md = actor('md');

  it('the MD has all of them over a member', () => {
    expect(allowed(abilitiesOn(md, target('committee')))).toEqual(['delete', 'setCard', 'setPermissions', 'setRole']);
  });

  it('over a person who waits or was rejected, only a decision and deletion', () => {
    for (const status of ['pending', 'rejected'] as const) {
      expect(allowed(abilitiesOn(md, target(null, { status })))).toEqual(['decideSignUp', 'delete']);
    }
  });

  it('the MD account keeps its role and cannot be deleted, even by the MD', () => {
    expect(allowed(abilitiesOn(md, target('md', { id: 'actor' })))).toEqual(['setCard']);
    const deputy = actor('committee', { permissions: [...PERMISSION_KEYS] });
    expect(allowed(abilitiesOn(deputy, target('md')))).toEqual([]);
    expect(allowed(abilitiesOn(actor('hr_head'), target('md')))).toEqual([]);
    expect(canRequestOwnDeletion(md)).toBe(false);
  });

  it('nobody raises their own role or card with an extra permission', () => {
    const deputy = actor('committee', { permissions: [...PERMISSION_KEYS] });
    expect(allowed(abilitiesOn(deputy, target('committee', { id: 'actor' })))).toEqual([]);
    expect(allowed(abilitiesOn(deputy, target('committee')))).toEqual(['setCard', 'setRole']);
  });

  it('the HR Head only asks', () => {
    expect(allowed(abilitiesOn(actor('hr_head'), target('committee')))).toEqual(['requestRole']);
  });

  it('members are seen by those who list members, others by those who decide sign-ups', () => {
    expect(canView(actor('dg'), target('committee'))).toBe(true);
    expect(canView(actor('dg'), target(null, { status: 'pending' }))).toBe(false);
    const approver = actor('committee', { permissions: ['approve_users'] });
    expect(canView(approver, target('committee'))).toBe(false);
    expect(canView(approver, target(null, { status: 'pending' }))).toBe(true);
  });
});
