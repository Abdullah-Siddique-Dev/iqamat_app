import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AppError } from '../../http/errors';

const MINUTE = 60_000;

const ip = (req: Request) => ipKeyGenerator(req.ip ?? '');
const email = (req: Request) => {
  const value = (req.body as { email?: unknown } | undefined)?.email;
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 254) : '';
};

const limiter = (minutes: number, limit: number, keyGenerator: (req: Request) => string): RequestHandler =>
  rateLimit({
    windowMs: minutes * MINUTE,
    limit,
    keyGenerator,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'rate_limited', 'Too many attempts. Try again later')),
  });

/**
 * Counted in memory: correct for one API process, which is the plan (one VM).
 * Limits per address are wide, because a whole meeting can share one connection.
 */
export function createRateLimits() {
  const guesses = [
    limiter(15, 10, (req) => `${ip(req)}|${email(req)}`),
    limiter(15, 50, email), // the same account attacked from many addresses
  ];
  const mails = [limiter(60, 5, email), limiter(60, 100, ip)];
  return {
    any: limiter(15, 600, ip),
    /** Endpoints where a password or code can be guessed. */
    guess: guesses,
    /** Endpoints that send an email. */
    mail: mails,
  };
}
