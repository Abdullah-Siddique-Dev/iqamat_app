import { z } from 'zod';
import type { FieldError } from './errors';

export const CARD_TIERS = ['metal', 'silver', 'gold', 'diamond'] as const;
export const CARD_LEVELS = ['A', 'B', 'C', 'D'] as const;

export const cardTierSchema = z.enum(CARD_TIERS);
export const cardLevelSchema = z.enum(CARD_LEVELS);
export type CardTier = z.infer<typeof cardTierSchema>;
export type CardLevel = z.infer<typeof cardLevelSchema>;

/** A card a person can ask for at sign-up. The admin can rename cards, so always show `name`. */
export const cardOptionSchema = z.object({
  id: z.number().int(),
  tier: cardTierSchema,
  level: cardLevelSchema,
  name: z.string(),
  description: z.string().nullable(),
});
export type CardOption = z.infer<typeof cardOptionSchema>;

export const cardOptionsResponseSchema = z.object({ data: z.array(cardOptionSchema) });

const key = (error: FieldError) => error;

export const editCardSchema = z.object({
  name: z.string(key('required')).trim().min(1, key('required')).max(40, key('too_long')),
  description: z.string(key('required')).trim().max(500, key('too_long')),
});
export type EditCard = z.infer<typeof editCardSchema>;

export const cardRequestInputSchema = z.object({ cardId: z.number(key('card_required')).int(key('card_required')) });
export const cardDecisionSchema = z.object({
  approve: z.boolean(),
  remarks: z.string().trim().max(500, key('too_long')),
});
export type CardDecision = z.infer<typeof cardDecisionSchema>;

/** The signed-in person's card. */
export const myCardSchema = z.object({
  cardId: z.number().int().nullable(),
  cardName: z.string().nullable(),
  /** When another card may be asked for. Null means now. */
  requestFrom: z.string().nullable(),
  lastRequest: z
    .object({ cardName: z.string(), status: z.enum(['pending', 'approved', 'rejected']), remarks: z.string().nullable() })
    .nullable(),
});
export type MyCard = z.infer<typeof myCardSchema>;
export const myCardResponseSchema = z.object({ data: myCardSchema });

export const cardRequestSchema = z.object({
  id: z.string(),
  personName: z.string(),
  currentCard: z.string().nullable(),
  requestedCard: z.string(),
  createdAt: z.string(),
});
export type CardRequest = z.infer<typeof cardRequestSchema>;
export const cardRequestsResponseSchema = z.object({ data: z.array(cardRequestSchema) });
