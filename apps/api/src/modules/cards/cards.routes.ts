import { cardDecisionSchema, cardRequestInputSchema, editCardSchema, setCardSchema } from '@iqamat/contracts';
import { Router } from 'express';
import type { Pool } from '../../db/pool';
import { currentActor } from '../../http/authenticate';
import { numericId, smallId, userId } from '../../http/params';
import { createCardsService } from './cards.service';

export function cardsRoutes(pool: Pool): Router {
  const router = Router();
  const cards = createCardsService(pool);

  router.get('/me/card', async (req, res) => {
    res.json({ data: await cards.mine(currentActor(req)) });
  });
  router.put('/cards/:id', async (req, res) => {
    await cards.edit(currentActor(req), smallId(req), editCardSchema.parse(req.body));
    res.status(204).end();
  });
  router.put('/users/:userId/card', async (req, res) => {
    await cards.setCard(currentActor(req), userId(req), setCardSchema.parse(req.body).cardId);
    res.status(204).end();
  });
  router.get('/card-change-requests', async (req, res) => {
    res.json({ data: await cards.listRequests(currentActor(req)) });
  });
  router.post('/card-change-requests', async (req, res) => {
    await cards.request(currentActor(req), cardRequestInputSchema.parse(req.body).cardId);
    res.status(201).json({ data: null });
  });
  router.post('/card-change-requests/:id/decision', async (req, res) => {
    await cards.decide(currentActor(req), numericId(req), cardDecisionSchema.parse(req.body));
    res.status(204).end();
  });
  return router;
}
