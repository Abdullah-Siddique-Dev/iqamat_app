import { z } from 'zod';

export const ERROR_CODES = [
  'bad_request',
  'invalid_code',
  'unauthenticated',
  'invalid_credentials',
  'forbidden',
  'email_not_verified',
  'not_approved',
  'not_found',
  'conflict',
  'role_taken',
  'already_decided',
  'request_pending',
  'too_early',
  'no_change',
  'hr_needs_md',
  'payload_too_large',
  'validation_failed',
  'rate_limited',
  'internal',
] as const;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Form messages travel as keys, so the app can show them in English or Urdu. */
export const FIELD_ERRORS = [
  'required',
  'too_long',
  'email_invalid',
  'gmail_only',
  'password_too_short',
  'code_invalid',
  'card_required',
  'card_unavailable',
] as const;
export type FieldError = (typeof FIELD_ERRORS)[number];

/** `message` is a FieldError for form fields, otherwise plain English for developers. */
export const fieldIssueSchema = z.object({ path: z.string(), message: z.string() });
export type FieldIssue = z.infer<typeof fieldIssueSchema>;

export const errorResponseSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.array(fieldIssueSchema).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
