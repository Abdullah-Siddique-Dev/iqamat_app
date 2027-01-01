import { ROLE_KEYS, USER_STATUSES } from '@iqamat/contracts';
import { describe, expect, it } from 'vitest';
import { canUseApp } from './auth.policy';

describe('canUseApp', () => {
  it.each(ROLE_KEYS)('allows an approved %s', (roleKey) => {
    expect(canUseApp({ status: 'approved', roleKey })).toBe(true);
  });

  it.each(USER_STATUSES.filter((status) => status !== 'approved'))('denies every role while %s', (status) => {
    for (const roleKey of [...ROLE_KEYS, null]) expect(canUseApp({ status, roleKey })).toBe(false);
  });

  it('denies an approved person without a role', () => {
    expect(canUseApp({ status: 'approved', roleKey: null })).toBe(false);
  });
});
