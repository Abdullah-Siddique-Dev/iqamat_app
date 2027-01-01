import type { Me, Session } from '@iqamat/contracts';

interface Answer {
  status: number;
  body?: unknown;
}
type Handler = Answer | ((body: unknown, token: string | undefined) => Answer | Promise<Answer>);

/** Stands in for the server. A request without a handler fails like a dropped connection. */
export function createFakeApi() {
  const handlers = new Map<string, Handler>();
  const calls: { route: string; body: unknown; token: string | undefined }[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('http://api.test/api/v1', '')}`;
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const token = (init.headers as Record<string, string>).Authorization?.replace('Bearer ', '');
    calls.push({ route, body, token });
    const handler = handlers.get(route);
    if (!handler) throw new TypeError('Network request failed');
    const { status, body: answer = null } = typeof handler === 'function' ? await handler(body, token) : handler;
    return { ok: status < 400, status, json: async () => answer };
  }) as unknown as typeof fetch;
  return {
    on: (route: string, handler: Handler) => void handlers.set(route, handler),
    off: (route: string) => void handlers.delete(route),
    callsTo: (route: string) => calls.filter((call) => call.route === route),
  };
}

export const ok = (data: unknown): Answer => ({ status: 200, body: { data } });
export const fail = (status: number, code: string, details?: object[]): Answer => ({
  status,
  body: { error: { code, message: code, ...(details && { details }) } },
});

const nothingAllowed: Me['can'] = {
  listMembers: false,
  decideSignUps: false,
  setRoles: false,
  setCards: false,
  requestRoleChanges: false,
  decideRoleRequests: false,
  renameCards: false,
  viewHistory: false,
  deleteUsers: false,
};
export const person = (changes: Partial<Me> = {}): Me => ({
  id: '0d3f8a3e-6c1b-4a52-9a55-0f6a2f1f7c11',
  email: 'amina@gmail.com',
  fullName: 'Amina',
  status: 'pending',
  roleKey: null,
  can: nothingAllowed,
  ...changes,
});
export const sessionFor = (user: Me): Session => ({ accessToken: 'access-1', refreshToken: 'refresh-1', user });
