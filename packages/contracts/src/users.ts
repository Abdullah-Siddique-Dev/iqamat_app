import { z } from 'zod';
import { roleKeySchema } from './roles';

export const USER_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const userStatusSchema = z.enum(USER_STATUSES);
export type UserStatus = z.infer<typeof userStatusSchema>;

/** The signed-in person, as they see themselves. */
export const meSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  fullName: z.string(),
  status: userStatusSchema,
  roleKey: roleKeySchema.nullable(),
});
export type Me = z.infer<typeof meSchema>;

export const meResponseSchema = z.object({ data: meSchema });
