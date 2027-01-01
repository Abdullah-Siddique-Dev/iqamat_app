import { z } from 'zod';
import { AppError } from './errors';

export const pageQuerySchema = z.object({
  cursor: z.string().max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;

export interface Page<Item> {
  data: Item[];
  meta: { nextCursor: string | null };
}

/** Repositories read one row more than the page: that row only says whether there is a next page. */
export function toPage<Row, Item>(
  rows: Row[],
  limit: number,
  cursorOf: (row: Row) => unknown,
  toItem: (row: Row) => Item,
): Page<Item> {
  const last = rows.length > limit ? rows[limit - 1] : undefined;
  const nextCursor = last === undefined ? null : Buffer.from(JSON.stringify(cursorOf(last))).toString('base64url');
  return { data: rows.slice(0, limit).map(toItem), meta: { nextCursor } };
}

export function readCursor<T>(cursor: string | undefined, schema: z.ZodType<T>): T | null {
  if (cursor === undefined) return null;
  try {
    return schema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
  } catch {
    throw new AppError(400, 'bad_request', 'The cursor is not valid');
  }
}
