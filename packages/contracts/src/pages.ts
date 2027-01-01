import { z } from 'zod';

/** `nextCursor` goes into `?cursor=` for the next page. Null on the last page. */
export const pageResponseSchema = <Item extends z.ZodType>(item: Item) =>
  z.object({ data: z.array(item), meta: z.object({ nextCursor: z.string().nullable() }) });
