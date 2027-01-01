import type { Me } from '@iqamat/contracts';
import type { Request, RequestHandler } from 'express';
import { canUseApp } from '../modules/auth/auth.policy';
import type { AuthService } from '../modules/auth/auth.service';
import { AppError, unauthenticated } from './errors';

const actors = new WeakMap<Request, Me>();

/** The signed-in person. Throws when the route is not behind `authenticate`. */
export function currentActor(req: Request): Me {
  const actor = actors.get(req);
  if (!actor) throw unauthenticated();
  return actor;
}

/** Reads the person from the database on every request, so a changed role or status counts at once. */
export function authenticate(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const actor = token ? await auth.sessionUser(token) : null;
    if (!actor) throw unauthenticated();
    actors.set(req, actor);
    next();
  };
}

export const requireApproved: RequestHandler = (req, _res, next) => {
  if (!canUseApp(currentActor(req))) throw new AppError(403, 'not_approved', 'Your account is not approved');
  next();
};
