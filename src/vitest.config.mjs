// libraries
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// esbuild (Vite's default) does not emit decorator metadata, which NestJS needs to inject dependencies by type.
// SWC reads experimentalDecorators and emitDecoratorMetadata from tsconfig.json.
const plugins = [swc.vite({ module: { type: 'es6' } })];

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/testing/**'],
      reportsDirectory: 'coverage',
    },
    projects: [
      {
        // Isolated logic: no database, runs anywhere.
        plugins,
        test: {
          name: 'unit',
          globals: true,
          environment: 'node',
          include: ['src/**/*.spec.{ts,tsx}'],
          exclude: ['src/**/*.integration.spec.{ts,tsx}'],
        },
      },
      {
        // Real modules over a real PostgreSQL test database (see src/testing/). Files run one at a time because
        // they share that database.
        plugins,
        test: {
          name: 'integration',
          globals: true,
          environment: 'node',
          include: ['src/**/*.integration.spec.ts'],
          globalSetup: ['src/testing/global-setup.ts'],
          setupFiles: ['src/testing/setup-env.ts'],
          fileParallelism: false,
          testTimeout: 20000,
          hookTimeout: 30000,
        },
      },
    ],
  },
});
