/** Browser preview during development: kept in memory, so reloading the page signs out. */
let token: string | null = null;

export const tokenStore = {
  read: async (): Promise<string | null> => token,
  write: async (value: string): Promise<void> => {
    token = value;
  },
  clear: async (): Promise<void> => {
    token = null;
  },
};
