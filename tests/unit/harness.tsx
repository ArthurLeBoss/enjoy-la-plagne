import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../../src/App';
import { setFlagOverrides, type Flag } from '../../src/flags';
import { createFakeApi, emptyState, type FakeState } from '../../src/data/fakeApi';
import { seedDemo } from '../../src/data/demoSeed';

export const NOW = new Date('2026-12-07T15:42:00Z'); // lundi 7 décembre, 16h42 à La Plagne

/** Monte l'app V1 sur l'API en mémoire. `as` : pseudo d'un compte des données d'exemple. */
export async function mountV1(opts: { path?: string; as?: string; state?: FakeState; flags?: Partial<Record<Flag, boolean>> } = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  setFlagOverrides({ v1: true, ...opts.flags });
  const state = opts.state ?? seedDemo(() => NOW);
  if (opts.as) state.me = state.profiles.find((p) => p.pseudo === opts.as)?.id ?? null;
  const api = createFakeApi(state);
  const utils = render(
    <MemoryRouter initialEntries={[opts.path ?? '/']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App api={api} />
    </MemoryRouter>
  );
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  // Les écrans se chargent à la demande : on attend que la page soit montée.
  await waitFor(() => expect(utils.container.querySelector('main#main')).not.toBeNull(), { timeout: 5000 });
  return { ...utils, api, state, screen };
}

export function blankState() {
  return emptyState(() => NOW);
}
