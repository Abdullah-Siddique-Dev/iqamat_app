import { Router } from 'express';
import { z } from 'zod';
import type { Pool } from '../../db/pool';
import { currentActor } from '../../http/authenticate';
import { forbidden } from '../../http/errors';
import { pageQuerySchema, readCursor, toPage } from '../../http/pages';
import { canViewHistory } from '../users/users.policy';
import { listAudit } from './audit.repository';

export function auditRoutes(pool: Pool): Router {
  const router = Router();
  router.get('/audit-log', async (req, res) => {
    if (!canViewHistory(currentActor(req))) throw forbidden();
    const { cursor, limit } = pageQuerySchema.parse(req.query);
    const rows = await listAudit(pool, readCursor(cursor, z.string().regex(/^\d{1,18}$/)), limit);
    res.json(toPage(rows, limit, (row) => row.id, (row) => row));
  });
  return router;
}
