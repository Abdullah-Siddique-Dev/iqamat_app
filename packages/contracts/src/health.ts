import { z } from 'zod';

export const readinessSchema = z.object({
  data: z.object({ status: z.enum(['ready', 'not_ready']) }),
});
export type Readiness = z.infer<typeof readinessSchema>;
