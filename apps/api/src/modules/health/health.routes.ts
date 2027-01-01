import type { Readiness } from '@iqamat/contracts';
import { Router } from 'express';
import type { Pool } from '../../db/pool';

export function healthRoutes(pool: Pool): Router {
  const router = Router();

  // The process is alive. Must not depend on the database.
  router.get('/healthz', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  // The database answers and is migrated: roles are reference data from a migration.
  router.get('/readyz', async (req, res) => {
    let ready = false;
    try {
      const result = await pool.query<{ ready: boolean }>('select exists (select 1 from roles) as ready');
      ready = result.rows[0]?.ready ?? false;
    } catch (error) {
      req.log.error({ err: error }, 'database not ready');
    }
    const body: Readiness = { data: { status: ready ? 'ready' : 'not_ready' } };
    res.status(ready ? 200 : 503).json(body);
  });

  return router;
}
