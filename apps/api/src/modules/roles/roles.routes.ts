import { decisionSchema, roleRequestInputSchema, setRoleSchema } from '@iqamat/contracts';
import { Router } from 'express';
import type { Pool } from '../../db/pool';
import { currentActor } from '../../http/authenticate';
import { numericId, userId } from '../../http/params';
import { createRolesService } from './roles.service';

export function rolesRoutes(pool: Pool): Router {
  const router = Router();
  const roles = createRolesService(pool);

  router.put('/users/:userId/role', async (req, res) => {
    await roles.setRole(currentActor(req), userId(req), setRoleSchema.parse(req.body).roleKey);
    res.status(204).end();
  });
  router.get('/role-change-requests', async (req, res) => {
    res.json({ data: await roles.list(currentActor(req)) });
  });
  router.post('/role-change-requests', async (req, res) => {
    await roles.request(currentActor(req), roleRequestInputSchema.parse(req.body));
    res.status(201).json({ data: null });
  });
  router.post('/role-change-requests/:id/decision', async (req, res) => {
    await roles.decide(currentActor(req), numericId(req), decisionSchema.parse(req.body).approve);
    res.status(204).end();
  });
  return router;
}
