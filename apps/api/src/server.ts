import { resolve } from 'node:path';
import { pino } from 'pino';
import { createApp } from './app';
import { parseEnv } from './config/env';
import { createPool } from './db/pool';
import { createFileMailer } from './mail/mailer';

const env = parseEnv(process.env);
const logger = pino({ level: env.LOG_LEVEL });
const pool = createPool(env.DATABASE_URL);
pool.on('error', (error) => logger.error({ err: error }, 'idle database connection failed'));

const app = createApp({
  pool,
  logger,
  mailer: createFileMailer(resolve('.mail')),
  secrets: { access: env.JWT_ACCESS_SECRET, refresh: env.JWT_REFRESH_SECRET, emailCode: env.EMAIL_CODE_SECRET },
  corsOrigins: env.CORS_ORIGINS,
  trustProxyHops: env.TRUST_PROXY_HOPS,
});
const server = app.listen(env.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'could not start');
    process.exit(1);
  }
  logger.info({ port: env.PORT }, 'api listening');
});

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'shutting down');
  setTimeout(() => process.exit(1), 10_000).unref(); // do not hang on a stuck request
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
