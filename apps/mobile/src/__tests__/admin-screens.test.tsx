import type { Me, Person, PersonSummary } from '@iqamat/contracts';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { createFakeApi, fail, ok, person } from '../../test/fakeApi';
import { strings } from '@/i18n/en';

jest.mock('@/api/config', () => ({ apiUrl: () => 'http://api.test' }));
jest.mock('expo-secure-store', () => {
  const saved = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => saved.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void saved.set(key, value),
    deleteItemAsync: async (key: string) => void saved.delete(key),
  };
});

const ID = '7d1f8a3e-6c1b-4a52-9a55-0f6a2f1f7c22';
const AT = '2027-01-01T10:00:00.000Z';
const nobody = person().can;
const everything = Object.fromEntries(Object.keys(nobody).map((key) => [key, true])) as Me['can'];
const md = person({ status: 'approved', roleKey: 'md', can: { ...everything, requestRoleChanges: false } });
const hrHead = person({ status: 'approved', roleKey: 'hr_head', can: { ...nobody, listMembers: true, requestRoleChanges: true } });
const member = person({ status: 'approved', roleKey: 'committee' });

const bilal: PersonSummary = { id: ID, fullName: 'Bilal', status: 'approved', roleKey: 'committee', cardName: 'Gold-A' };
const cannot: Person['can'] = {
  decideSignUp: false,
  setRole: false,
  requestRole: false,
  setCard: false,
  setPermissions: false,
  delete: false,
};
const details = (changes: Partial<Person>): Person => ({
  ...bilal,
  cardId: 9,
  requestedCardId: 9,
  createdAt: AT,
  email: 'bilal@gmail.com',
  permissions: [],
  deletionRequestedAt: null,
  can: cannot,
  ...changes,
});
const waitingBilal = details({
  status: 'pending',
  roleKey: null,
  cardId: null,
  can: { ...cannot, decideSignUp: true, delete: true },
});
const page = (data: unknown[], nextCursor: string | null = null) => ({ status: 200, body: { data, meta: { nextCursor } } });
const done = { status: 204 };

let api: ReturnType<typeof createFakeApi>;
beforeEach(async () => {
  api = createFakeApi();
  await SecureStore.setItemAsync('iqamat.refreshToken', 'refresh-1');
  api.on('POST /auth/refresh', ok({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
  api.on('GET /auth/card-options', ok([9, 10].map((id) => ({ id, tier: 'gold', level: 'A', name: `Gold-${id}`, description: null }))));
  api.on('GET /overview', ok({ signUps: 3, cardRequests: 0, roleRequests: 0, deletionRequests: 1 }));
});

const open = (me: Me, initialUrl = '/') => {
  api.on('GET /me', ok(me));
  return renderRouter('src/app', { initialUrl });
};
const title = (name: string) => screen.findByRole('header', { name });
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
/** The dialog repeats the label of the button that opened it, and comes last. */
const confirm = async (name: string) => {
  await waitFor(() => expect(screen.getAllByRole('button', { name })).toHaveLength(2));
  await fireEvent.press(screen.getAllByRole('button', { name })[1]!);
};
const choose = async (name: string) => fireEvent.press(await screen.findByRole('radio', { name }));
const sent = (route: string) => api.callsTo(route).map((call) => call.body);

describe('home', () => {
  it('shows a member nothing of the administration', async () => {
    await open(member);
    await screen.findByRole('button', { name: strings.myCard.title });
    for (const name of [strings.members.title, strings.history.title, strings.roleRequests.title, strings.editCards.title]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('shows the MD how much waits', async () => {
    await open(md);
    await screen.findByRole('button', { name: `${strings.signUps.title}, 3` });
    await screen.findByRole('button', { name: `${strings.deletionRequests.title}, 1` });
    await screen.findByRole('button', { name: strings.cardRequests.title });
  });

  it('explains a refusal and asks again who the person is', async () => {
    api.on('GET /audit-log', fail(403, 'forbidden'));
    await open(member, '/admin/history');
    await screen.findByText(strings.errors.forbidden);
    await waitFor(() => expect(api.callsTo('GET /me').length).toBeGreaterThan(1));
  });
});

describe('sign-ups', () => {
  beforeEach(() => {
    api.on('GET /users?status=pending', page([{ ...bilal, status: 'pending', roleKey: null }]));
    api.on(`GET /users/${ID}`, ok(waitingBilal));
  });

  it('approves with role and card together', async () => {
    api.on(`POST /users/${ID}/approve`, done);
    await open(md);
    await press(`${strings.signUps.title}, 3`);
    await press('Bilal, Gold-A');
    await choose(strings.roles.trainee);
    await choose('Gold-10');
    await press(strings.person.approve);
    await waitFor(() => expect(sent(`POST /users/${ID}/approve`)).toEqual([{ roleKey: 'trainee', cardId: 10 }]));
    await waitFor(() => expect(api.callsTo('GET /overview').length).toBeGreaterThan(1)); // the counts are read again
  });

  it('explains a role without a free place', async () => {
    api.on(`POST /users/${ID}/approve`, fail(409, 'role_taken'));
    await open(md, `/admin/people/${ID}`);
    await choose(strings.roles.hr_head);
    await press(strings.person.approve);
    await screen.findByText(strings.errors.role_taken);
  });

  it('offers a helper no role and no card', async () => {
    api.on(`POST /users/${ID}/approve`, done);
    await open({ ...member, can: { ...nobody, decideSignUps: true } }, `/admin/people/${ID}`);
    await press(strings.person.approve);
    await waitFor(() => expect(sent(`POST /users/${ID}/approve`)).toEqual([{ roleKey: 'general_member', cardId: 9 }]));
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('rejects only after a second yes', async () => {
    api.on(`POST /users/${ID}/reject`, done);
    await open(md, `/admin/people/${ID}`);
    await press(strings.person.reject);
    await title(strings.person.rejectTitle('Bilal'));
    await press(strings.common.cancel);
    expect(screen.queryByText(strings.person.rejectText)).toBeNull();
    expect(sent(`POST /users/${ID}/reject`)).toHaveLength(0);
    await press(strings.person.reject);
    await confirm(strings.person.reject);
    await waitFor(() => expect(sent(`POST /users/${ID}/reject`)).toHaveLength(1));
  });
});

describe('members', () => {
  it('loads further pages and searches by name', async () => {
    api.on('GET /users?status=approved', page([bilal], 'next page'));
    api.on('GET /users?status=approved&cursor=next%20page', page([{ ...bilal, id: md.id, fullName: 'Zaid' }]));
    api.on('GET /users?status=approved&search=x%26y', page([]));
    await open(md, '/admin/members');
    await press(strings.common.more);
    await screen.findByText('Zaid');
    expect(screen.queryByRole('button', { name: strings.common.more })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(strings.members.search), ' x&y ');
    await screen.findByText(strings.members.empty);
  });

  it('changes role, card and authority', async () => {
    api.on(`GET /users/${ID}`, ok(details({ can: { ...cannot, setRole: true, setCard: true, setPermissions: true } })));
    api.on(`PUT /users/${ID}/role`, done);
    api.on(`PUT /users/${ID}/card`, done);
    api.on(`PUT /users/${ID}/permissions/approve_users`, done);
    await open(md, `/admin/people/${ID}`);
    await choose(strings.roles.dg);
    await press(strings.person.saveRole);
    await title(strings.person.roleTitle('Bilal', strings.roles.dg));
    await confirm(strings.person.saveRole);
    await waitFor(() => expect(sent(`PUT /users/${ID}/role`)).toEqual([{ roleKey: 'dg' }]));
    await choose('Gold-10');
    await press(strings.person.saveCard);
    await waitFor(() => expect(sent(`PUT /users/${ID}/card`)).toEqual([{ cardId: 10 }]));
    await fireEvent(screen.getByLabelText(strings.permissions.approve_users), 'valueChange', true);
    await waitFor(() => expect(sent(`PUT /users/${ID}/permissions/approve_users`)).toHaveLength(1));
  });

  it('lets the HR Head only ask the MD', async () => {
    api.on(`GET /users/${ID}`, ok(details({ email: null, permissions: null, can: { ...cannot, requestRole: true } })));
    api.on('POST /role-change-requests', { status: 201, body: { data: null } });
    await open(hrHead, `/admin/people/${ID}`);
    await choose(strings.roles.general_member);
    await press(strings.person.sendRole);
    await confirm(strings.person.sendRole);
    await screen.findByText(strings.person.requestSent);
    expect(screen.getByRole('radio', { name: strings.roles.committee })).toBeChecked(); // the role is still the same
    expect(screen.queryByRole('button', { name: strings.person.sendRole })).toBeNull();
    expect(sent('POST /role-change-requests')).toEqual([{ userId: ID, roleKey: 'general_member' }]);
    expect(screen.queryByRole('button', { name: strings.person.delete })).toBeNull();
  });

  it('deletes a person who asked for it, after a second yes', async () => {
    api.on('GET /users?status=approved&deletionRequested=true', page([bilal]));
    api.on(`GET /users/${ID}`, ok(details({ deletionRequestedAt: AT, can: { ...cannot, delete: true } })));
    api.on(`DELETE /users/${ID}`, done);
    await open(md);
    await press(`${strings.deletionRequests.title}, 1`);
    await press(`Bilal, ${strings.roles.committee} · Gold-A`);
    await screen.findByText(strings.person.wantsDeletion('1 Jan 2027'));
    await press(strings.person.delete);
    await title(strings.person.deleteTitle('Bilal'));
    expect(sent(`DELETE /users/${ID}`)).toHaveLength(0);
    await confirm(strings.person.delete);
    await title(strings.deletionRequests.title);
    expect(sent(`DELETE /users/${ID}`)).toHaveLength(1);
  });
});

describe('requests', () => {
  it('decides a card request with remarks', async () => {
    api.on('GET /card-change-requests', ok([{ id: '5', personName: 'Bilal', currentCard: 'Gold-9', requestedCard: 'Gold-10', createdAt: AT }]));
    api.on('POST /card-change-requests/5/decision', done);
    await open(md, '/admin/card-requests');
    await fireEvent.changeText(await screen.findByLabelText(strings.cardRequests.remarks), 'Later');
    await press(strings.common.refuse);
    await waitFor(() => expect(sent('POST /card-change-requests/5/decision')).toEqual([{ approve: false, remarks: 'Later' }]));
  });

  const roleRequest = {
    id: '6',
    personName: 'Bilal',
    currentRole: 'committee',
    requestedRole: 'trainee',
    requestedByName: 'Hamza',
    status: 'pending',
    createdAt: AT,
  };
  it('lets the MD decide a role request', async () => {
    api.on('GET /role-change-requests', ok([roleRequest]));
    api.on('POST /role-change-requests/6/decision', done);
    await open(md, '/admin/role-requests');
    await press(strings.common.approve);
    await waitFor(() => expect(sent('POST /role-change-requests/6/decision')).toEqual([{ approve: true }]));
  });

  it('shows the HR Head the outcome without buttons', async () => {
    api.on('GET /role-change-requests', ok([{ ...roleRequest, status: 'rejected' }]));
    await open(hrHead, '/admin/role-requests');
    await screen.findByText(new RegExp(strings.requestStatus.rejected));
    expect(screen.queryByRole('button', { name: strings.common.approve })).toBeNull();
  });
});

describe('cards and history', () => {
  it('renames a card', async () => {
    api.on('PUT /cards/10', done);
    await open(md, '/admin/cards');
    await choose('Gold-10');
    const name = await screen.findByLabelText(strings.editCards.name);
    await fireEvent.changeText(name, ' ');
    await press(strings.editCards.save);
    await screen.findByText(strings.fieldErrors.required);
    await fireEvent.changeText(name, 'Star');
    await press(strings.editCards.save);
    await screen.findByText(strings.editCards.saved);
    expect(sent('PUT /cards/10')).toEqual([{ name: 'Star', description: '' }]);
  });

  it('tells who asked, who did it and what changed', async () => {
    api.on('GET /audit-log', page([
      { id: '2', action: 'role_changed', subjectName: 'Bilal', requested: true, requestedByName: 'Hamza', actorName: 'Amina', details: { from: 'committee', to: 'trainee' }, createdAt: AT },
      { id: '1', action: 'user_deleted', subjectName: null, requested: false, requestedByName: null, actorName: 'Amina', details: { from: 'dg' }, createdAt: AT },
    ]));
    await open(md, '/admin/history');
    await title(`${strings.history.actions.role_changed}: Bilal`);
    await screen.findByText(/Committee → Trainee Requested by Hamza Done by Amina/);
    await title(strings.history.actions.user_deleted);
  });
});

describe('own card and account', () => {
  const mine = { cardId: 9, cardName: 'Gold-9', requestFrom: null, lastRequest: null };

  it('asks for another card', async () => {
    api.on('GET /me/card', ok(mine));
    api.on('POST /card-change-requests', fail(409, 'request_pending'));
    await open(member);
    await press(strings.myCard.title);
    await title('Gold-9');
    expect(screen.queryByRole('radio', { name: 'Gold-9' })).toBeNull(); // the present card is no choice
    await choose('Gold-10');
    await press(strings.myCard.send);
    await screen.findByText(strings.errors.request_pending);
    expect(sent('POST /card-change-requests')).toEqual([{ cardId: 10 }]);
  });

  it('says when the next request is possible', async () => {
    api.on('GET /me/card', ok({ ...mine, requestFrom: AT, lastRequest: { cardName: 'Gold-9', status: 'approved', remarks: 'Well done' } }));
    await open(member, '/my-card');
    await screen.findByText(strings.myCard.wait('1 Jan 2027'));
    await screen.findByText(`${strings.requestStatus.approved}. Well done`);
    expect(screen.queryByRole('button', { name: strings.myCard.send })).toBeNull();
  });

  it('asks for deletion after a second yes, and can take it back', async () => {
    api.on('GET /me/deletion-request', ok({ requestedAt: null }));
    api.on('PUT /me/deletion-request', () => {
      api.on('GET /me/deletion-request', ok({ requestedAt: AT }));
      return done;
    });
    api.on('DELETE /me/deletion-request', done);
    await open(member, '/account');
    await press(strings.account.ask);
    await title(strings.account.askTitle);
    await confirm(strings.account.ask);
    await screen.findByText(strings.account.asked('1 Jan 2027'));
    await press(strings.account.withdraw);
    await waitFor(() => expect(sent('DELETE /me/deletion-request')).toHaveLength(1));
  });

  it('offers the MD no deletion', async () => {
    await open(md, '/account');
    await screen.findByText(strings.account.mdStays);
    expect(screen.queryByRole('button', { name: strings.account.ask })).toBeNull();
  });
});
