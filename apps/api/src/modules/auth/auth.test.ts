import { randomUUID } from 'node:crypto';
import { cardOptionsResponseSchema, errorResponseSchema, meResponseSchema, sessionResponseSchema, tokensResponseSchema } from '@iqamat/contracts';
import { SignJWT } from 'jose';
import request, { type Response } from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, testSecrets } from '../../../test/testApp';
import { testDatabaseUrl } from '../../../test/testEnv';
import { createPool } from '../../db/pool';

const pool = createPool(testDatabaseUrl('TEST_DATABASE_URL'));
const DOMAIN = '@gmail.com';
const created: string[] = [];
afterAll(async () => {
  await pool.query('delete from users where email = any($1)', [created]);
  await pool.end();
});

const PASSWORD = 'correct horse battery';
let app: ReturnType<typeof createTestApp>['app'];
let mailbox: ReturnType<typeof createTestApp>['mailbox'];
let email: string;
beforeEach(() => {
  ({ app, mailbox } = createTestApp(pool));
  email = `t${randomUUID().replaceAll('-', '')}${DOMAIN}`;
  created.push(email);
});

const post = (path: string, body: object) => request(app).post(`/api/v1/auth${path}`).send(body);
const me = (accessToken: string) => request(app).get('/api/v1/me').set('Authorization', `Bearer ${accessToken}`);
const errorOf = (response: Response) => errorResponseSchema.parse(response.body).error;
const signUp = (changes: object = {}) =>
  post('/sign-up', { fullName: 'Test Person', email, password: PASSWORD, requestedCardId: 1, ...changes });
const lastCode = () => {
  const code = /\b[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}\b/.exec(mailbox.at(-1)?.text ?? '')?.[0];
  if (!code) throw new Error('no code in the last email');
  return code;
};
const verify = (changes: object = {}) => post('/verify-email', { email, password: PASSWORD, code: lastCode(), ...changes });
const signIn = (password = PASSWORD) => post('/sign-in', { email, password });
const refresh = (refreshToken: string) => post('/refresh', { refreshToken });

/** A person who signed up and confirmed the email. */
async function member() {
  await signUp().expect(202);
  return sessionResponseSchema.parse((await verify().expect(200)).body).data;
}
/** Codes are limited to one a minute; tests do not wait. */
const ageCodes = () =>
  pool.query(
    `update email_tokens set created_at = created_at - interval '2 minutes' where user_id = (select id from users where email = $1)`,
    [email],
  );

describe('sign-up', () => {
  it('offers the 16 cards without sign-in', async () => {
    const response = await request(app).get('/api/v1/auth/card-options').expect(200);
    expect(cardOptionsResponseSchema.parse(response.body).data).toHaveLength(16);
  });

  it('creates a pending person with the requested card, no role and no card', async () => {
    const { user } = await member();
    expect(user).toMatchObject({ email, fullName: 'Test Person', status: 'pending', roleKey: null });
    const { rows } = await pool.query('select card_id, requested_card_id, email_verified_at from users where id = $1', [user.id]);
    expect(rows[0]).toMatchObject({ card_id: null, requested_card_id: 1 });
    expect(rows[0]).not.toHaveProperty('email_verified_at', null);
  });

  it.each([
    ['another provider', { email: 'a@yahoo.com' }, 'email', 'gmail_only'],
    ['a lookalike domain', { email: 'a@gmail.com.evil.com' }, 'email', 'gmail_only'],
    ['no email', { email: 'gmail.com' }, 'email', 'email_invalid'],
    ['a short password', { password: '123456789' }, 'password', 'password_too_short'],
    ['a blank name', { fullName: '   ' }, 'fullName', 'required'],
    ['an unknown card', { requestedCardId: 999 }, 'requestedCardId', 'card_unavailable'],
  ])('rejects %s', async (_name, changes, path, message) => {
    const response = await signUp(changes).expect(422);
    expect(errorOf(response)).toMatchObject({ code: 'validation_failed', details: [{ path, message }] });
    expect(mailbox).toHaveLength(0);
  });

  it('ignores attempts to set status or role', async () => {
    await signUp({ status: 'approved', roleKey: 'md', role_key: 'md' }).expect(202);
    const { rows } = await pool.query('select status, role_key from users where email = $1', [email]);
    expect(rows[0]).toEqual({ status: 'pending', role_key: null });
  });

  it('answers the same for an existing account, and changes nothing in it', async () => {
    await member();
    const response = await signUp({ fullName: 'Attacker', password: 'attacker password' }).expect(202);
    expect(response.body).toEqual({ data: null });
    expect(mailbox.at(-1)?.subject).toContain('already have an account');
    await signIn().expect(200);
    await signIn('attacker password').expect(401);
  });

  it('stores only hashes', async () => {
    const { refreshToken } = await member();
    const { rows } = await pool.query<{ password: string; code: Buffer; token: Buffer }>(
      `select c.password_hash as password, e.token_hash as code, r.token_hash as token
       from users u join user_credentials c on c.user_id = u.id
       join email_tokens e on e.user_id = u.id join refresh_tokens r on r.user_id = u.id where u.email = $1`,
      [email],
    );
    expect(rows[0]?.password).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(rows[0]?.code.toString()).not.toContain(lastCode().replace('-', ''));
    expect(rows[0]?.token.toString()).not.toBe(refreshToken);
    expect(rows[0]?.token).toHaveLength(32);
  });
});

describe('email confirmation', () => {
  it('is required before sign-in', async () => {
    await signUp();
    expect(errorOf(await signIn().expect(403)).code).toBe('email_not_verified');
  });

  it('accepts the code in any capitals, with or without the dash', async () => {
    await signUp();
    await verify({ code: ` ${lastCode().replace('-', '').toLowerCase()} ` }).expect(200);
  });

  it('refuses a wrong code', async () => {
    await signUp();
    expect(errorOf(await verify({ code: 'AAAA-AAAA' }).expect(400)).code).toBe('invalid_code');
  });

  it('refuses an expired code', async () => {
    await signUp();
    await pool.query(
      `update email_tokens set expires_at = now() - interval '1 second' where user_id = (select id from users where email = $1)`,
      [email],
    );
    await verify().expect(400);
  });

  it('refuses the right code with a wrong password', async () => {
    // A stranger signed the owner up with another password: the owner's code must not open that account.
    await signUp({ password: 'strangers password' });
    expect(errorOf(await verify().expect(401)).code).toBe('invalid_credentials');
  });

  it('lets the real owner sign up again over an unconfirmed attempt', async () => {
    await signUp({ password: 'strangers password', fullName: 'Stranger' });
    await signUp({ fullName: 'Owner' });
    const { user } = sessionResponseSchema.parse((await verify().expect(200)).body).data;
    expect(user.fullName).toBe('Owner');
    await signIn('strangers password').expect(401);
  });

  it('sends one code a minute, and a new code replaces the old one', async () => {
    await signUp();
    const first = lastCode();
    await post('/verify-email/resend', { email }).expect(202);
    expect(mailbox).toHaveLength(1);
    await ageCodes();
    await post('/verify-email/resend', { email }).expect(202);
    expect(mailbox).toHaveLength(2);
    await verify({ code: first }).expect(400);
    await verify().expect(200);
  });

  it('says nothing about unknown or confirmed emails', async () => {
    await member();
    const sent = mailbox.length;
    await post('/verify-email/resend', { email }).expect(202);
    await post('/verify-email/resend', { email: `nobody${DOMAIN}` }).expect(202);
    expect(mailbox).toHaveLength(sent);
  });
});

describe('sign-in', () => {
  it('works with the email in other capitals', async () => {
    await member();
    await post('/sign-in', { email: email.toUpperCase(), password: PASSWORD }).expect(200);
  });

  it('forbids storing the answer', async () => {
    await member();
    await signIn().expect('Cache-Control', 'no-store');
  });

  it('answers the same for a wrong password and an unknown email', async () => {
    await member();
    const wrong = await signIn('wrong password').expect(401);
    const unknown = await post('/sign-in', { email: `nobody${DOMAIN}`, password: PASSWORD }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('treats SQL in a field as text', async () => {
    await post('/sign-in', { email: "' or '1'='1", password: "' or '1'='1" }).expect(401);
    await post('/sign-in', { email: { $ne: null }, password: ['x'] }).expect(422);
  });

  it('stops password guessing', async () => {
    await member(); // confirming the email was attempt 1 of 10
    for (let attempt = 2; attempt <= 10; attempt += 1) await signIn('wrong password').expect(401);
    const blocked = await signIn().expect(429);
    expect(errorOf(blocked).code).toBe('rate_limited');
  });

  it('limits the emails sent to one address', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) await post('/password-reset', { email }).expect(202);
    await post('/password-reset', { email }).expect(429);
  });
});

describe('access', () => {
  const closed = '/api/v1/anything-else';

  it('needs a token', async () => {
    expect(errorOf(await request(app).get('/api/v1/me').expect(401)).code).toBe('unauthenticated');
    await request(app).get(closed).expect(401);
    await me('not-a-token').expect(401);
  });

  it.each(['pending', 'rejected'])('shows a %s person only their own status', async (status) => {
    const { accessToken, user } = await member();
    await pool.query("update users set status = $2, role_key = 'dg' where id = $1", [user.id, status]);
    const own = meResponseSchema.parse((await me(accessToken).expect(200)).body).data;
    expect(own.status).toBe(status);
    const denied = await request(app).get(closed).set('Authorization', `Bearer ${accessToken}`).expect(403);
    expect(errorOf(denied).code).toBe('not_approved');
  });

  it('opens at once after approval and closes at once after rejection, with the same token', async () => {
    const { accessToken, user } = await member();
    const open = () => request(app).get(closed).set('Authorization', `Bearer ${accessToken}`);
    await pool.query("update users set status = 'approved', role_key = 'general_member' where id = $1", [user.id]);
    await open().expect(404); // past the gate; the page itself does not exist
    await pool.query("update users set status = 'rejected' where id = $1", [user.id]);
    await open().expect(403);
  });

  it('refuses a token that is forged, expired, unsigned or of the other kind', async () => {
    const { refreshToken, user } = await member();
    const { rows } = await pool.query<{ sid: string }>('select family_id as sid from refresh_tokens where user_id = $1', [user.id]);
    const claims = { sub: user.id, sid: rows[0]?.sid };
    const sign = (secret: string, expires: string) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer('iqamat-api')
        .setAudience('access')
        .setExpirationTime(expires)
        .sign(new TextEncoder().encode(secret));
    await me(await sign(testSecrets.access, '5m')).expect(200); // the control: only the differences below matter
    await me(await sign('another-secret-another-secret-12', '5m')).expect(401);
    await me(await sign(testSecrets.access, '-1m')).expect(401);
    await me(refreshToken).expect(401);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'none' })}.${encode({ ...claims, iss: 'iqamat-api', aud: 'access', exp: 9_999_999_999 })}.`;
    await me(unsigned).expect(401);
  });
});

describe('sessions', () => {
  it('rotate the refresh token', async () => {
    const session = await member();
    const next = tokensResponseSchema.parse((await refresh(session.refreshToken).expect(200)).body).data;
    expect(next.refreshToken).not.toBe(session.refreshToken);
    await me(next.accessToken).expect(200);
    await refresh(next.refreshToken).expect(200);
  });

  it('end when a used refresh token comes back', async () => {
    const session = await member();
    const next = tokensResponseSchema.parse((await refresh(session.refreshToken)).body).data;
    await refresh(session.refreshToken).expect(401);
    await refresh(next.refreshToken).expect(401);
    await me(next.accessToken).expect(401);
  });

  it('give a new token to only one of two simultaneous requests', async () => {
    const { refreshToken } = await member();
    const answers = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 401]);
  });

  it('refuse an access token as refresh token', async () => {
    const { accessToken } = await member();
    await refresh(accessToken).expect(401);
  });

  it('end at sign-out, on this device only', async () => {
    const first = await member();
    const second = sessionResponseSchema.parse((await signIn()).body).data;
    await post('/sign-out', { refreshToken: first.refreshToken }).expect(204);
    await me(first.accessToken).expect(401);
    await refresh(first.refreshToken).expect(401);
    await me(second.accessToken).expect(200);
  });

  it('accept sign-out with an unknown token', () => post('/sign-out', { refreshToken: 'gone' }).expect(204));
});

describe('password reset', () => {
  const NEW_PASSWORD = 'a completely new one';
  const confirm = (changes: object = {}) =>
    post('/password-reset/confirm', { email, code: lastCode(), newPassword: NEW_PASSWORD, ...changes });

  it('changes the password and signs every device out', async () => {
    const session = await member();
    await post('/password-reset', { email }).expect(202);
    await confirm().expect(204);
    await me(session.accessToken).expect(401);
    await refresh(session.refreshToken).expect(401);
    await signIn().expect(401);
    await signIn(NEW_PASSWORD).expect(200);
  });

  it('accepts a code once', async () => {
    await member();
    await post('/password-reset', { email });
    await confirm().expect(204);
    await confirm({ newPassword: 'another new password' }).expect(400);
    await signIn(NEW_PASSWORD).expect(200);
  });

  it('does not accept a confirmation code', async () => {
    await signUp();
    await confirm().expect(400);
  });

  it('does not accept the code of another person', async () => {
    await member();
    await post('/password-reset', { email });
    const other = `t${randomUUID().replaceAll('-', '')}${DOMAIN}`;
    created.push(other);
    await signUp({ email: other });
    const code = mailbox.at(-2)?.text.match(/[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}/)?.[0];
    await confirm({ email: other, code }).expect(400);
    await confirm({ code }).expect(204);
  });

  it('says nothing about unknown emails', async () => {
    await post('/password-reset', { email }).expect(202);
    expect(mailbox).toHaveLength(0);
    await post('/password-reset/confirm', { email, code: 'AAAA-AAAA', newPassword: NEW_PASSWORD }).expect(400);
  });

  it('does not open the account of a pending person', async () => {
    await member();
    await post('/password-reset', { email });
    await confirm().expect(204);
    const { user } = sessionResponseSchema.parse((await signIn(NEW_PASSWORD)).body).data;
    expect(user.status).toBe('pending');
  });
});
