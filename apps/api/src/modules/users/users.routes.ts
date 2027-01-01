import { approveUserSchema, permissionKeySchema, roleKeySchema, userStatusSchema } from '@iqamat/contracts';
import { type Request, Router } from 'express';
import { z } from 'zod';
import type { Pool } from '../../db/pool';
import { currentActor } from '../../http/authenticate';
import { notFound } from '../../http/errors';
import { pageQuerySchema } from '../../http/pages';
import { userId } from '../../http/params';
import { toMe } from './users.policy';
import { createUsersService } from './users.service';

/** What a person may see before approval: their own status. */
export function ownStatusRoutes(): Router {
  const router = Router();
  router.get('/me', (req, res) => {
    res.json({ data: toMe(currentActor(req)) });
  });
  return router;
}

const listQuerySchema = pageQuerySchema.extend({
  status: userStatusSchema.default('approved'),
  roleKey: roleKeySchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  deletionRequested: z.stringbool().default(false),
});

function permissionKey(req: Request) {
  const result = permissionKeySchema.safeParse(req.params['key']);
  if (!result.success) throw notFound();
  return result.data;
}

export function usersRoutes(pool: Pool): Router {
  const router = Router();
  const users = createUsersService(pool);

  router.get('/overview', async (req, res) => {
    res.json({ data: await users.overview(currentActor(req)) });
  });

  router.get('/me/deletion-request', async (req, res) => {
    res.json({ data: { requestedAt: await users.deletionRequestedAt(currentActor(req)) } });
  });
  router.put('/me/deletion-request', async (req, res) => {
    await users.requestDeletion(currentActor(req), true);
    res.status(204).end();
  });
  router.delete('/me/deletion-request', async (req, res) => {
    await users.requestDeletion(currentActor(req), false);
    res.status(204).end();
  });

  router.get('/users', async (req, res) => {
    const { cursor, limit, ...filter } = listQuerySchema.parse(req.query);
    res.json(await users.list(currentActor(req), filter, { cursor, limit }));
  });
  router.get('/users/:userId', async (req, res) => {
    res.json({ data: await users.get(currentActor(req), userId(req)) });
  });
  router.delete('/users/:userId', async (req, res) => {
    await users.delete(currentActor(req), userId(req));
    res.status(204).end();
  });
  router.post('/users/:userId/approve', async (req, res) => {
    await users.approve(currentActor(req), userId(req), approveUserSchema.parse(req.body));
    res.status(204).end();
  });
  router.post('/users/:userId/reject', async (req, res) => {
    await users.reject(currentActor(req), userId(req));
    res.status(204).end();
  });
  router.put('/users/:userId/permissions/:key', async (req, res) => {
    await users.setPermission(currentActor(req), userId(req), permissionKey(req), true);
    res.status(204).end();
  });
  router.delete('/users/:userId/permissions/:key', async (req, res) => {
    await users.setPermission(currentActor(req), userId(req), permissionKey(req), false);
    res.status(204).end();
  });
  return router;
}
