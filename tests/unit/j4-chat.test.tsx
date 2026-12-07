import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { mountV1, NOW } from './harness';
import { App } from '../../src/App';
import { setFlagOverrides } from '../../src/flags';
import { createFakeApi } from '../../src/data/fakeApi';
import { seedDemo } from '../../src/data/demoSeed';

beforeEach(() => setFlagOverrides({}));

function mountAs(state: ReturnType<typeof seedDemo>, uid: string) {
  // Instance avec sa propre session, posée sur les mêmes données : un « navigateur » de plus.
  const prev = state.me;
  state.me = uid;
  const inst = createFakeApi(state, { ownSession: true });
  state.me = prev;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const r = render(
    <MemoryRouter initialEntries={['/activites/a-trace/chat']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App api={inst} />
    </MemoryRouter>,
    { container: host }
  );
  return { ...r, host };
}

describe('J4 · chat', () => {
  it('deux navigateurs échangent en temps réel', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    setFlagOverrides({ v1: true });
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    const lea = mountAs(state, 'u-lea');
    const marco = mountAs(state, 'u-marco');
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const leaView = within(lea.host);
    const marcoView = within(marco.host);
    await leaView.findByText('Je monte avec la navette de 8h05.');
    await u.type(leaView.getByLabelText('Écris au groupe'), 'Je garde une place au télésiège');
    await u.click(leaView.getByRole('button', { name: 'Envoyer' }));
    expect(await marcoView.findByText('Je garde une place au télésiège')).toBeInTheDocument();
  });

  it('un non-inscrit ne lit rien', async () => {
    await mountV1({ path: '/activites/a-trace/chat', as: 'marie.v' });
    expect(await screen.findByText("Tu n'as plus accès à ce salon.")).toBeInTheDocument();
    expect(screen.queryByText('Je serai là à 8h20, devant les caisses.')).toBeNull();
    expect(screen.queryByLabelText('Écris au groupe')).toBeNull();
  });

  it('salon fermé : on relit, on n’écrit plus', async () => {
    const state = seedDemo(() => NOW);
    const a = state.activities.find((x) => x.id === 'a-trace');
    if (a) { a.starts_at = '2026-12-06T07:30:00Z'; a.ends_at = '2026-12-06T09:30:00Z'; }
    await mountV1({ path: '/activites/a-trace/chat', as: 'lea_snow', state });
    expect(await screen.findByText('Je serai là à 8h20, devant les caisses.')).toBeInTheDocument();
    expect(screen.getByText('Salon fermé. Tu peux relire les messages, plus en écrire.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Écris au groupe')).toBeNull();
  });

  it('message masqué par la modération et signalement d’un message', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    const m = state.messages.find((x) => x.body?.startsWith("Quelqu'un a un forfait"));
    if (m) m.hidden = true;
    await mountV1({ path: '/activites/a-trace/chat', as: 'lea_snow', state });
    expect(await screen.findByText('Message masqué par la modération.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Je monte avec la navette de 8h05.' }));
    await u.click(screen.getByRole('button', { name: 'Signaler ce message' }));
    await u.click(screen.getByRole('radio', { name: 'Spam ou pub' }));
    await u.click(screen.getByRole('button', { name: 'Envoyer le signalement' }));
    expect(await screen.findByText('Merci. La modération regarde. Le contenu reste visible en attendant.')).toBeInTheDocument();
    expect(state.reports).toHaveLength(1);
  });

  it('message système d’ouverture et tag de langue d’un autre', async () => {
    await mountV1({ path: '/activites/a-trace/chat', as: 'lea_snow' });
    expect(await screen.findByText('Salon ouvert ! Les inscrits le rejoignent en cliquant sur « Je viens ».')).toBeInTheDocument();
    const jake = screen.getByText('Hey! Can I join with a splitboard?').closest('.bubble') as HTMLElement;
    expect(within(jake).getByText('EN')).toBeInTheDocument();
  });

  it('les non lus retombent à zéro à l’ouverture du chat', async () => {
    const { api, unmount } = await mountV1({ path: '/activites/a-trace/chat', as: 'marco.bp' });
    await screen.findByText('Je serai là à 8h20, devant les caisses.');
    await vi.waitFor(async () => expect((await api.myUnread())['a-trace'] ?? 0).toBe(0));
    unmount();
  });
});
