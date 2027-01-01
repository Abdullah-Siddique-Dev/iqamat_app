import * as SecureStore from 'expo-secure-store';

const KEY = 'iqamat.refreshToken';

/** The refresh token, encrypted by Android. The access token is never stored. */
export const tokenStore = {
  async read(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(KEY);
    } catch {
      // Unreadable, for example after the phone was restored from a backup: sign in again.
      await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
      return null;
    }
  },
  write: (token: string): Promise<void> => SecureStore.setItemAsync(KEY, token),
  clear: (): Promise<void> => SecureStore.deleteItemAsync(KEY),
};
