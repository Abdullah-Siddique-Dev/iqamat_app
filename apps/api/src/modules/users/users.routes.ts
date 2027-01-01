import { Router } from 'express';
import { currentActor } from '../../http/authenticate';

/** What a person may see before approval: their own status. */
export function ownStatusRoutes(): Router {
  const router = Router();
  router.get('/me', (req, res) => {
    res.json({ data: currentActor(req) });
  });
  return router;
}
