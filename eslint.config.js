import js from '@eslint/js';
import expo from 'eslint-config-expo/flat.js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['**/node_modules/', '**/dist/', '**/.expo/', '**/expo-env.d.ts', 'docs/']),
  {
    files: ['apps/mobile/**/*.{ts,tsx,js}'],
    extends: [expo],
    rules: { 'import/no-unresolved': 'off' }, // TypeScript already checks imports, including the @/ alias
  },
  {
    files: ['apps/api/**/*.ts', 'packages/**/*.ts', 'database/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    // The app and the API share contracts only.
    files: ['apps/mobile/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['@iqamat/api*', '**/apps/api/**'] }] },
  },
]);
