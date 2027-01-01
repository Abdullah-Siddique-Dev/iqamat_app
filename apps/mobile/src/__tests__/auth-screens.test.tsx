import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { createFakeApi, fail, ok, person, sessionFor } from '../../test/fakeApi';
import { strings } from '@/i18n/en';
import { session } from '@/session/session';

jest.mock('@/api/config', () => ({ apiUrl: () => 'http://api.test' }));
jest.mock('expo-secure-store', () => {
  const saved = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => saved.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void saved.set(key, value),
    deleteItemAsync: async (key: string) => void saved.delete(key),
  };
});

const KEY = 'iqamat.refreshToken';
const PASSWORD = 'correct horse battery';
const cards = ['A', 'B'].map((level, index) => ({
  id: index + 9,
  tier: 'gold',
  level,
  name: `Gold-${level}`,
  description: null,
}));

let api: ReturnType<typeof createFakeApi>;
beforeEach(async () => {
  api = createFakeApi();
  api.on('GET /auth/card-options', ok(cards));
  api.on('POST /auth/sign-out', { status: 204 });
  await session.end();
});

const open = (initialUrl = '/') => renderRouter('src/app', { initialUrl });
const title = (name: string) => screen.findByRole('header', { name });
const type = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

async function fillSignIn() {
  await type(strings.fields.email, 'Amina@gmail.com');
  await type(strings.fields.password, PASSWORD);
  await press(strings.signIn.submit);
}

describe('signed out', () => {
  it.each(['/', '/waiting'])('shows sign-in instead of %s', async (url) => {
    await open(url);
    await title(strings.signIn.title);
  });

  it('marks empty fields without asking the server', async () => {
    await open();
    await press(strings.signIn.submit);
    expect(await screen.findAllByText(strings.fieldErrors.required)).toHaveLength(2);
    expect(api.callsTo('POST /auth/sign-in')).toHaveLength(0);
  });

  it('explains a wrong password', async () => {
    api.on('POST /auth/sign-in', fail(401, 'invalid_credentials'));
    await open();
    await fillSignIn();
    await screen.findByText(strings.errors.invalid_credentials);
  });

  it('explains a missing connection', async () => {
    await open();
    await fillSignIn();
    await screen.findByText(strings.errors.unreachable);
  });
});

describe('sign-up', () => {
  const fill = async (email: string) => {
    await type(strings.fields.fullName, 'Amina');
    await type(strings.fields.gmail, email);
    await type(strings.fields.password, PASSWORD);
    await fireEvent.press(await screen.findByRole('radio', { name: 'Gold-B' }));
    await press(strings.signUp.submit);
  };

  it('asks for a card', async () => {
    await open('/sign-up');
    await press(strings.signUp.submit);
    await screen.findByText(strings.fieldErrors.card_required);
  });

  it('accepts Gmail only', async () => {
    await open('/sign-up');
    await fill('amina@yahoo.com');
    await screen.findByText(strings.fieldErrors.gmail_only);
    expect(api.callsTo('POST /auth/sign-up')).toHaveLength(0);
  });

  it('leads through the code to the waiting screen', async () => {
    api.on('POST /auth/sign-up', { status: 202, body: { data: null } });
    api.on('POST /auth/verify-email', ok(sessionFor(person())));
    await open('/sign-up');
    await fill(' Amina@gmail.com ');
    await title(strings.verify.title);
    expect(api.callsTo('POST /auth/sign-up')[0]?.body).toEqual({
      fullName: 'Amina',
      email: 'amina@gmail.com',
      password: PASSWORD,
      requestedCardId: 10,
    });
    await type(strings.fields.code, 'abcd-2345');
    await press(strings.verify.submit);
    await title(strings.waiting.title);
    expect(api.callsTo('POST /auth/verify-email')[0]?.body).toEqual({
      email: 'amina@gmail.com',
      password: PASSWORD,
      code: 'ABCD2345',
    });
    await expect(SecureStore.getItemAsync(KEY)).resolves.toBe('refresh-1');
  });

  it('shows a field the server refused', async () => {
    api.on('POST /auth/sign-up', fail(422, 'validation_failed', [{ path: 'requestedCardId', message: 'card_unavailable' }]));
    await open('/sign-up');
    await fill('amina@gmail.com');
    await screen.findByText(strings.fieldErrors.card_unavailable);
  });

  it('offers a retry when the cards cannot be loaded', async () => {
    api.on('GET /auth/card-options', fail(500, 'internal'));
    await open('/sign-up');
    await screen.findByText(new RegExp(strings.signUp.cardsFailed));
    api.on('GET /auth/card-options', ok(cards));
    await press(strings.common.retry);
    await screen.findByRole('radio', { name: 'Gold-A' });
  });
});

describe('email confirmation', () => {
  it('follows a sign-in with an unconfirmed email', async () => {
    api.on('POST /auth/sign-in', fail(403, 'email_not_verified'));
    api.on('POST /auth/verify-email', fail(400, 'invalid_code'));
    await open();
    await fillSignIn();
    await title(strings.verify.title);
    await type(strings.fields.code, 'ABCD2345');
    await press(strings.verify.submit);
    await screen.findByText(strings.errors.invalid_code);
  });

  it('cannot be opened without an email and password', async () => {
    await open('/verify-email');
    await title(strings.signIn.title);
  });
});

describe('password reset', () => {
  it('asks for a code, changes the password and returns to sign-in', async () => {
    api.on('POST /auth/password-reset', { status: 202, body: { data: null } });
    api.on('POST /auth/password-reset/confirm', { status: 204 });
    api.on('POST /auth/sign-in', fail(401, 'invalid_credentials'));
    await open();
    await fillSignIn();
    await screen.findByText(strings.errors.invalid_credentials);
    await press(strings.signIn.forgot);
    await type(strings.fields.email, 'amina@gmail.com');
    await press(strings.reset.request);
    await type(strings.fields.code, 'ABCD-2345');
    await type(strings.fields.newPassword, 'short');
    await press(strings.reset.submit);
    await screen.findByText(strings.fieldErrors.password_too_short);
    await type(strings.fields.newPassword, 'a completely new one');
    await press(strings.reset.submit);
    await screen.findByText(strings.signIn.passwordChanged);
    expect(api.callsTo('POST /auth/password-reset/confirm')).toHaveLength(1);
    expect(screen.queryByText(strings.errors.invalid_credentials)).toBeNull();
    expect(router.canGoBack()).toBe(false); // one sign-in screen, not two
  });
});

describe('signed in', () => {
  beforeEach(async () => {
    await SecureStore.setItemAsync(KEY, 'refresh-1');
    api.on('POST /auth/refresh', ok({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
  });

  it.each(['/', '/sign-in', '/sign-up'])('keeps a pending person on the waiting screen instead of %s', async (url) => {
    api.on('GET /me', ok(person()));
    await open(url);
    await title(strings.waiting.title);
  });

  it('tells a rejected person, even if they have a role', async () => {
    api.on('GET /me', ok(person({ status: 'rejected', roleKey: 'dg' })));
    await open();
    await title(strings.waiting.rejectedTitle);
  });

  it('opens the app after approval without a new sign-in', async () => {
    api.on('GET /me', ok(person()));
    await open();
    await title(strings.waiting.title);
    api.on('GET /me', ok(person({ status: 'approved', roleKey: 'committee' })));
    await press(strings.waiting.check);
    await title(strings.home.welcome('Amina'));
    await screen.findByText(strings.roles.committee);
  });

  it('stays signed in without a connection', async () => {
    api.off('POST /auth/refresh');
    await open();
    await screen.findByText(strings.errors.unreachable, undefined, { timeout: 4000 });
    await expect(SecureStore.getItemAsync(KEY)).resolves.toBe('refresh-1');
  });

  it('returns to sign-in when the session is over', async () => {
    api.on('POST /auth/refresh', fail(401, 'unauthenticated'));
    await open();
    await title(strings.signIn.title);
  });

  it('shows nothing of the last person to the next one', async () => {
    api.on('GET /me', ok(person({ status: 'approved', roleKey: 'md' })));
    await open();
    await title(strings.home.welcome('Amina'));
    await press(strings.account.title);
    await press(strings.common.signOut);
    api.on('POST /auth/sign-in', ok(sessionFor(person({ id: '7d1f8a3e-6c1b-4a52-9a55-0f6a2f1f7c22', fullName: 'Bilal' }))));
    await fillSignIn();
    await title(strings.waiting.title);
    expect(screen.queryByText(/Amina/)).toBeNull();
  });

  it('signs out and forgets the token', async () => {
    api.on('GET /me', ok(person()));
    await open();
    await press(strings.common.signOut);
    await title(strings.signIn.title);
    await waitFor(() => expect(api.callsTo('POST /auth/sign-out')).toHaveLength(1));
    await expect(SecureStore.getItemAsync(KEY)).resolves.toBeNull();
  });
});
