import type { Express } from 'express';
import { pino } from 'pino';
import { type AppDeps, createApp } from '../src/app';
import type { Pool } from '../src/db/pool';
import type { Mail } from '../src/mail/mailer';

export const testSecrets = { access: 'access-'.repeat(6), refresh: 'refresh-'.repeat(6), emailCode: 'code-'.repeat(8) };

/** An app with its own rate-limit counters and a mailbox that keeps what it would have sent. */
export function createTestApp(pool: Pool, options: Partial<AppDeps> = {}): { app: Express; mailbox: Mail[] } {
  const mailbox: Mail[] = [];
  const mailer = { send: (mail: Mail) => Promise.resolve(void mailbox.push(mail)) };
  const app = createApp({ pool, logger: pino({ level: 'silent' }), mailer, secrets: testSecrets, ...options });
  return { app, mailbox };
}
