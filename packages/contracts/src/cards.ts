import { z } from 'zod';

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
