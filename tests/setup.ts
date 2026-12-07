import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import '../src/i18n';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  try { localStorage.clear(); } catch { /* ignore */ }
});
