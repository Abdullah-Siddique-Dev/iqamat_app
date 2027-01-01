import { randomUUID } from 'node:crypto';
import type { PermissionKey, RoleKey, UserStatus } from '@iqamat/contracts';
import type { Express } from 'express';
import request, { type Test } from 'supertest';
import type { Pool } from '../src/db/pool';
import { createTokens } from '../src/modules/auth/tokens';
import { testSecrets } from './testApp';

interface NewPerson {
  name?: string;
  status?: UserStatus;
  role?: RoleKey | null;
  cardId?: number | null;
  requestedCardId?: number | null;
  /** How long ago the card changed. Default: never. */
  cardAgeDays?: number;
  permissions?: PermissionKey[];
  emailVerified?: boolean;
}
export interface TestPerson {
  id: string;
  call: (method: 'get' | 'post' | 'put' | 'delete', path: string, body?: object) => Test;
}

/** Saves people straight into the database, already signed in. */
export function createPeople(pool: Pool, app: Express) {
  const ids: string[] = [];
  const tokens = createTokens(testSecrets);

  return {
    async add(person: NewPerson = {}): Promise<TestPerson> {
      const { status = 'approved', role = status === 'approved' ? 'general_member' : null } = person;
      const { rows } = await pool.query<{ id: string }>(
        `insert into users (email, full_name, status, role_key, card_id, requested_card_id, card_changed_at, email_verified_at)
         values ($1, $2, $3, $4, $5, $6, now() - make_interval(days => $7), case when $8 then now() end)
         returning id`,
        [
          `p${randomUUID().replaceAll('-', '')}@gmail.com`,
          person.name ?? 'Test Person',
          status,
          role,
          person.cardId ?? null,
          person.requestedCardId ?? null,
          person.cardAgeDays ?? null,
          person.emailVerified ?? true,
        ],
      );
      const id = rows[0]?.id as string;
      ids.push(id);
      for (const permission of person.permissions ?? []) {
        await pool.query('insert into user_permissions (user_id, permission) values ($1, $2)', [id, permission]);
      }
      const session = randomUUID();
      await pool.query(
        `insert into refresh_tokens (user_id, family_id, token_hash, expires_at) values ($1, $2, $3, now() + interval '1 day')`,
        [id, session, Buffer.from(session)],
      );
      const token = await tokens.signAccess(id, session);
      return {
        id,
        call: (method, path, body) => {
          const call = request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);
          return body ? call.send(body) : call;
        },
      };
    },
    async removeAll(): Promise<void> {
      await pool.query('delete from users where id = any($1)', [ids.splice(0)]);
    },
  };
}
