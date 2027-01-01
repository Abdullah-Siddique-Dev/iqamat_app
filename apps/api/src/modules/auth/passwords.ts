import argon2 from 'argon2';

// OWASP minimum for Argon2id (architecture.md §6)
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string): Promise<string> => argon2.hash(password, OPTIONS);

export const isOutdatedHash = (hash: string): boolean => argon2.needsRehash(hash, OPTIONS);

let unknownAccountHash: Promise<string> | undefined;

/** An unknown account costs the same time as a wrong password, so timing does not reveal who has an account. */
export async function checkPassword(hash: string | null, password: string): Promise<boolean> {
  unknownAccountHash ??= hashPassword('no account has this password');
  const matches = await argon2.verify(hash ?? (await unknownAccountHash), password);
  return hash !== null && matches;
}
