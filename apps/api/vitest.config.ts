import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', '../../database/tests/**/*.test.ts'],
    globalSetup: ['./test/globalSetup.ts'],
  },
});
