import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));

// Bundles our own code, including packages/contracts. npm packages stay in node_modules.
await build({
  absWorkingDir: at('..'),
  entryPoints: { server: 'src/server.ts', migrate: 'scripts/migrate.ts', 'create-md': 'scripts/createMd.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  packages: 'external',
  alias: { '@iqamat/contracts': at('../../../packages/contracts/src/index.ts') },
  logLevel: 'info',
});
