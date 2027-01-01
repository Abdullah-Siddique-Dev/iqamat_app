import type { SignIn } from '@iqamat/contracts';

let current: SignIn | null = null;

/** Carries email and password from sign-up or sign-in to the code screen. Memory only, never in a link or on disk. */
export const unconfirmed = {
  get: () => current,
  set: (credentials: SignIn) => {
    current = credentials;
  },
  clear: () => {
    current = null;
  },
};
