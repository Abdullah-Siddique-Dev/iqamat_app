import { z } from 'zod';
import { pageResponseSchema } from './pages';

export const HISTORY_ACTIONS = [
  'user_approved',
  'user_rejected',
  'user_deleted',
  'role_changed',
  'role_request_rejected',
  'card_changed',
  'card_request_rejected',
  'card_edited',
  'permission_granted',
  'permission_revoked',
] as const;
export const historyActionSchema = z.enum(HISTORY_ACTIONS);
export type HistoryAction = z.infer<typeof historyActionSchema>;

/** Role keys, permission keys or card names, depending on the action. */
export const historyDetailsSchema = z.object({
  from: z.string().nullish(),
  to: z.string().nullish(),
  card: z.string().nullish(),
});
export type HistoryDetails = z.infer<typeof historyDetailsSchema>;

/** A name is null once that account is deleted: history keeps no personal data. */
export const historyEntrySchema = z.object({
  id: z.string(),
  action: historyActionSchema,
  subjectName: z.string().nullable(),
  requested: z.boolean(),
  requestedByName: z.string().nullable(),
  actorName: z.string().nullable(),
  details: historyDetailsSchema,
  createdAt: z.string(),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export const historyResponseSchema = pageResponseSchema(historyEntrySchema);
