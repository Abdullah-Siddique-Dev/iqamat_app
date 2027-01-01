import type { Tokens } from '@iqamat/contracts';
import { useSyncExternalStore } from 'react';
import { tokenStore } from './tokenStore';

export type SessionStatus = 'restoring' | 'signedOut' | 'signedIn';

let status: SessionStatus = 'restoring';
let accessToken: string | null = null;
const listeners = new Set<() => void>();

function setStatus(next: SessionStatus): void {
  status = next;
  listeners.forEach((listener) => listener());
}

/** Whether somebody is signed in on this phone. Who it is comes from the API (`useMe`). */
export const session = {
  status: () => status,
  accessToken: () => accessToken,
  refreshToken: () => tokenStore.read(),

  async restore(): Promise<void> {
    setStatus((await tokenStore.read()) ? 'signedIn' : 'signedOut');
  },
  async start(tokens: Tokens): Promise<void> {
    await tokenStore.write(tokens.refreshToken);
    accessToken = tokens.accessToken;
    if (status !== 'signedIn') setStatus('signedIn');
  },
  async end(): Promise<void> {
    accessToken = null;
    await tokenStore.clear();
    setStatus('signedOut');
  },
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSessionStatus = (): SessionStatus => useSyncExternalStore(subscribe, session.status, session.status);
