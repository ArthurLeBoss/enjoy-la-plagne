import { defineConfig, devices } from '@playwright/test';

// Parcours e2e sur la version démo (données en mémoire, drapeau V1 allumé). Voir docs/DECISIONS.md.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'off', locale: 'fr-FR' },
  projects: [{ name: 'mobile', use: { ...devices['Pixel 7'], locale: 'fr-FR' } }],
  webServer: {
    command: 'npm run -s build:demo && npx vite preview --outDir dist-demo --port 4173 --strictPort',
    url: 'http://localhost:4173',
    timeout: 180_000,
    reuseExistingServer: true
  }
});
