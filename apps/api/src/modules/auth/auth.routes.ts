import {
  emailOnlySchema,
  refreshTokenSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  verifyEmailSchema,
} from '@iqamat/contracts';
import { Router } from 'express';
import { createRateLimits } from './auth.rateLimits';
import type { AuthService } from './auth.service';

/** Open to everybody: these are the ways into the app. */
export function authRoutes(auth: AuthService): Router {
  const router = Router();
  const limits = createRateLimits();
  router.use(limits.any);

  router.get('/card-options', async (_req, res) => {
    res.json({ data: await auth.cardOptions() });
  });

  router.post('/sign-up', ...limits.mail, async (req, res) => {
    await auth.signUp(signUpSchema.parse(req.body));
    res.status(202).json({ data: null });
  });

  router.post('/verify-email', ...limits.guess, async (req, res) => {
    res.json({ data: await auth.verifyEmail(verifyEmailSchema.parse(req.body)) });
  });

  router.post('/verify-email/resend', ...limits.mail, async (req, res) => {
    await auth.resendVerification(emailOnlySchema.parse(req.body));
    res.status(202).json({ data: null });
  });

  router.post('/sign-in', ...limits.guess, async (req, res) => {
    res.json({ data: await auth.signIn(signInSchema.parse(req.body)) });
  });

  router.post('/refresh', async (req, res) => {
    res.json({ data: await auth.refresh(refreshTokenSchema.parse(req.body).refreshToken) });
  });

  router.post('/sign-out', async (req, res) => {
    await auth.signOut(refreshTokenSchema.parse(req.body).refreshToken);
    res.status(204).end();
  });

  router.post('/password-reset', ...limits.mail, async (req, res) => {
    await auth.requestPasswordReset(emailOnlySchema.parse(req.body));
    res.status(202).json({ data: null });
  });

  router.post('/password-reset/confirm', ...limits.guess, async (req, res) => {
    await auth.resetPassword(resetPasswordSchema.parse(req.body));
    res.status(204).end();
  });

  return router;
}
