import { meResponseSchema } from '@iqamat/contracts';
import { createFakeApi, fail, ok, person } from '../../test/fakeApi';
import { session } from '@/session/session';
import { tokenStore } from '@/session/tokenStore';
import { ApiError, NetworkError, publicRequest, request, signOut } from './client';

jest.mock('./config', () => ({ apiUrl: () => 'http://api.test' }));
jest.mock('@/session/tokenStore', () => jest.requireActual('@/session/tokenStore.web'));

let api: ReturnType<typeof createFakeApi>;
beforeEach(async () => {
  api = createFakeApi();
  await session.end();
});

const read = () => request('/me', meResponseSchema);
const signedIn = () => session.start({ accessToken: 'access-1', refreshToken: 'refresh-1' });
const renewed = ok({ accessToken: 'access-2', refreshToken: 'refresh-2' });
/** Accepts only the access token `access-2`. */
const onlyNewToken = (_body: unknown, token: string | undefined) =>
  token === 'access-2' ? ok(person()) : fail(401, 'unauthenticated');

describe('publicRequest', () => {
  const readOpen = () => publicRequest('/me', meResponseSchema);

  it('returns the checked answer', async () => {
    api.on('GET /me', ok(person()));
    await expect(readOpen()).resolves.toEqual({ data: person() });
  });

  it('keeps the error code and the fields of the API', async () => {
    const details = [{ path: 'email', message: 'gmail_only' }];
    api.on('GET /me', fail(422, 'validation_failed', details));
    const error = await readOpen().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, code: 'validation_failed', details });
  });

  it('survives an error page that is not from the API', async () => {
    api.on('GET /me', { status: 502, body: '<html>' });
    await expect(readOpen()).rejects.toMatchObject({ status: 502, code: 'unknown' });
  });

  it('reports a dropped connection', async () => {
    await expect(readOpen()).rejects.toBeInstanceOf(NetworkError);
  });

  it('refuses an answer of the wrong shape', async () => {
    api.on('GET /me', ok({ id: 1 }));
    await expect(readOpen()).rejects.toThrow();
  });
});

describe('request', () => {
  it('renews an expired token once and repeats the request', async () => {
    await signedIn();
    api.on('GET /me', onlyNewToken);
    api.on('POST /auth/refresh', renewed);
    await expect(read()).resolves.toEqual({ data: person() });
    await expect(tokenStore.read()).resolves.toBe('refresh-2');
  });

  it('renews once for simultaneous requests, because a refresh token works once', async () => {
    await signedIn();
    api.on('GET /me', onlyNewToken);
    api.on('POST /auth/refresh', renewed);
    await Promise.all([read(), read(), read()]);
    expect(api.callsTo('POST /auth/refresh')).toHaveLength(1);
  });

  it('signs out when the session is over', async () => {
    await signedIn();
    api.on('GET /me', fail(401, 'unauthenticated'));
    api.on('POST /auth/refresh', fail(401, 'unauthenticated'));
    await expect(read()).rejects.toMatchObject({ status: 401 });
    expect(session.status()).toBe('signedOut');
    await expect(tokenStore.read()).resolves.toBeNull();
  });

  it('stays signed in when the connection drops during renewal', async () => {
    await signedIn();
    api.on('GET /me', fail(401, 'unauthenticated'));
    await expect(read()).rejects.toBeInstanceOf(NetworkError);
    expect(session.status()).toBe('signedIn');
    await expect(tokenStore.read()).resolves.toBe('refresh-1');
  });

  it('does not renew when access is refused', async () => {
    await signedIn();
    api.on('GET /me', fail(403, 'not_approved'));
    await expect(read()).rejects.toMatchObject({ code: 'not_approved' });
    expect(api.callsTo('POST /auth/refresh')).toHaveLength(0);
  });
});

describe('signOut', () => {
  it('forgets the session and tells the server', async () => {
    await signedIn();
    api.on('POST /auth/sign-out', { status: 204 });
    await signOut();
    expect(session.status()).toBe('signedOut');
    expect(api.callsTo('POST /auth/sign-out')[0]?.body).toEqual({ refreshToken: 'refresh-1' });
  });

  it('works without a connection', async () => {
    await signedIn();
    await signOut();
    expect(session.status()).toBe('signedOut');
    await expect(tokenStore.read()).resolves.toBeNull();
  });
});
