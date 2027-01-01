import type { Request } from 'express';
import { z } from 'zod';
import { notFound } from './errors';

/** An id of the wrong shape cannot exist, so it is answered like an unknown one. */
function param(req: Request, name: string, schema: z.ZodType<string>): string {
  const result = schema.safeParse(req.params[name]);
  if (!result.success) throw notFound();
  return result.data;
}

export const userId = (req: Request): string => param(req, 'userId', z.uuid());
/** `bigint` ids stay text (rules in database.md §1). */
export const numericId = (req: Request): string => param(req, 'id', z.string().regex(/^[1-9]\d{0,17}$/));
/** Ids of fixed lists such as the 16 cards (`smallint`). */
export const smallId = (req: Request): string => param(req, 'id', z.string().regex(/^[1-9]\d{0,3}$/));
