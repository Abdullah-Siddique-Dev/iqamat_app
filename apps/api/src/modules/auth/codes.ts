import { createHmac, randomInt } from 'node:crypto';
import { CODE_LENGTH } from '@iqamat/contracts';

export type CodePurpose = 'verify_email' | 'reset_password';
export const CODE_MINUTES: Record<CodePurpose, number> = { verify_email: 60, reset_password: 30 };

// 32 characters that cannot be mistaken for each other: 40 bits for 8 of them
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export const newCode = (): string => Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export const displayCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Keyed, because a plain hash of a short code could be guessed from a stolen database. */
export const hashCode = (secret: string, purpose: CodePurpose, userId: string, code: string): Buffer =>
  createHmac('sha256', secret).update(`${purpose}:${userId}:${code}`).digest();
