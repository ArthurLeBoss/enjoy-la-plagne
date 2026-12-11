import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  {
    extends: './vite.config.ts',
    test: {
      name: 'unit',
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.{ts,tsx}'],
      setupFiles: ['tests/setup.ts'],
      css: false
    }
  },
  {
    test: {
      name: 'db',
      environment: 'node',
      include: ['tests/db/**/*.test.ts'],
      globalSetup: ['tests/db/global-setup.ts'],
      pool: 'forks',
      poolOptions: { forks: { singleFork: true } },
      testTimeout: 20000,
      hookTimeout: 60000
    }
  }
]);
