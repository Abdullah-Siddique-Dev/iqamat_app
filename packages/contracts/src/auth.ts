import { z } from 'zod';
import type { FieldError } from './errors';
import { meSchema } from './users';

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const CODE_LENGTH = 8;

const key = (error: FieldError) => error;

/** Lower-cased, so one address cannot be registered twice with different capitals. */
const emailSchema = z
  .string(key('required'))
  .trim()
  .toLowerCase()
  .min(1, key('required'))
  .max(254, key('too_long'));

/** Sign-up accepts Gmail addresses only (owner decision, prd.md J1 and C10). */
const gmailSchema = emailSchema
  .pipe(z.email({ error: key('email_invalid'), abort: true }))
  .refine((email) => email.endsWith('@gmail.com'), key('gmail_only'));

const newPasswordSchema = z
  .string(key('required'))
  .min(PASSWORD_MIN_LENGTH, key('password_too_short'))
  .max(PASSWORD_MAX_LENGTH, key('too_long'));

/** An existing password is only compared, so older rules never lock anybody out. */
const passwordSchema = z.string(key('required')).min(1, key('required')).max(PASSWORD_MAX_LENGTH, key('too_long'));

/** Typed from an email: capitals, spaces and the dash do not matter. 0, 1, I and O are never used. */
const codeSchema = z
  .string(key('required'))
  .transform((value) => value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .pipe(z.string().regex(/^[2-9A-HJ-NP-Z]{8}$/, key('code_invalid')));

export const signUpSchema = z.object({
  fullName: z.string(key('required')).trim().min(1, key('required')).max(100, key('too_long')),
  email: gmailSchema,
  password: newPasswordSchema,
  requestedCardId: z.number(key('card_required')).int(key('card_required')),
});
export type SignUp = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({ email: emailSchema, password: passwordSchema });
export type SignIn = z.infer<typeof signInSchema>;

/** Needs the password too: a code alone must never open an account somebody else prepared. */
export const verifyEmailSchema = signInSchema.extend({ code: codeSchema });
export type VerifyEmail = z.infer<typeof verifyEmailSchema>;

export const emailOnlySchema = z.object({ email: emailSchema });
export type EmailOnly = z.infer<typeof emailOnlySchema>;

export const resetPasswordSchema = z.object({ email: emailSchema, code: codeSchema, newPassword: newPasswordSchema });
export type ResetPassword = z.infer<typeof resetPasswordSchema>;

export const refreshTokenSchema = z.object({ refreshToken: z.string().min(1).max(2048) });

export const tokensSchema = z.object({ accessToken: z.string(), refreshToken: z.string() });
export type Tokens = z.infer<typeof tokensSchema>;
export const tokensResponseSchema = z.object({ data: tokensSchema });

export const sessionSchema = tokensSchema.extend({ user: meSchema });
export type Session = z.infer<typeof sessionSchema>;
export const sessionResponseSchema = z.object({ data: sessionSchema });
