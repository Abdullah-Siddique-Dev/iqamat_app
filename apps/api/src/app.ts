import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Pool } from './db/pool';
import { authenticate, requireApproved } from './http/authenticate';
import { cors } from './http/cors';
import { errorHandler, notFoundHandler } from './http/errorHandler';
import type { Mailer } from './mail/mailer';
import { auditRoutes } from './modules/audit/audit.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { createAuthService } from './modules/auth/auth.service';
import { createTokens, type TokenSecrets } from './modules/auth/tokens';
import { cardsRoutes } from './modules/cards/cards.routes';
import { healthRoutes } from './modules/health/health.routes';
import { rolesRoutes } from './modules/roles/roles.routes';
import { ownStatusRoutes, usersRoutes } from './modules/users/users.routes';

export interface AppDeps {
  pool: Pool;
  logger: Logger;
  mailer: Mailer;
  secrets: TokenSecrets & { emailCode: string };
  corsOrigins?: readonly string[];
  /** How many proxies stand in front of the API. Wrong values let clients fake their address. */
  trustProxyHops?: number;
}

export function createApp({ pool, logger, mailer, secrets, corsOrigins = [], trustProxyHops = 0 }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxyHops);

  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/healthz' || req.url === '/readyz' },
      // Log no headers, query strings or bodies: they can carry tokens and personal data.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          path: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet());
  app.use(cors(corsOrigins));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRoutes(pool));

  const auth = createAuthService({
    pool,
    logger,
    mailer,
    tokens: createTokens(secrets),
    codeSecret: secrets.emailCode,
  });
  const v1 = Router();
  v1.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // tokens and personal data
    next();
  });
  v1.use('/auth', authRoutes(auth));
  v1.use(authenticate(auth));
  v1.use(ownStatusRoutes());
  v1.use(requireApproved);
  // Feature modules go below this line, so a forgotten check still leaves them closed to strangers.
  v1.use(usersRoutes(pool), rolesRoutes(pool), cardsRoutes(pool), auditRoutes(pool));
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
