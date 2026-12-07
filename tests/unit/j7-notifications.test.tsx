import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';
import { createFakeApi } from '../../src/data/fakeApi';

beforeEach(() => setFlagOverrides({}));

async function leaWritesTo(state: ReturnType<typeof seedDemo>, text: string) {
  state.me = 'u-lea';
  const inst = createFakeApi(state, { ownSession: true });
  state.me = null;
  await inst.sendMessage('a-trace', text, 'fr');
}

describe('J7 · notifications', () => {
  it('repli sans push : pastille sur Profil et boîte de nouveautés', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    await leaWritesTo(state, 'Un');
    await leaWritesTo(state, 'Deux');
    await mountV1({ path: '/', as: 'marco.bp', state });
    // Barre du bas (la barre desktop porte le même nom, cachée sur mobile).
    const nav = document.querySelector('.bottom-nav') as HTMLElement;
    expect(await within(nav).findByLabelText('1 nouveauté')).toBeInTheDocument();
    await u.click(within(nav).getByRole('link', { name: /Profil/ }));
    await u.click(await screen.findByRole('link', { name: /Notifications/ }));
    expect(await screen.findByText('2 nouveaux messages')).toBeInTheDocument();
    expect(screen.getByText(/Première trace avant le service/)).toBeInTheDocument();
  });

  it('sans support du push : explication honnête, les pastilles prennent le relais', async () => {
    await mountV1({ path: '/profil/notifications', as: 'marco.bp' });
    expect(await screen.findByText(/Les pastilles dans l'app te préviennent quand même|ajoute d'abord Enjoy à l'écran d'accueil/)).toBeInTheDocument();
    expect(screen.getByText("Une notification dit seulement le titre de la sortie ou de la question, jamais le texte des messages.")).toBeInTheDocument();
  });

  it('ouvrir le chat marque la nouveauté comme lue', async () => {
    const state = seedDemo(() => NOW);
    await leaWritesTo(state, 'Un');
    const { unmount } = await mountV1({ path: '/activites/a-trace/chat', as: 'marco.bp', state });
    await screen.findByText('Un');
    unmount();
    expect(state.notifs.filter((n) => n.user === 'u-marco' && !n.read_at)).toHaveLength(0);
  });

  it('passer de la liste d’attente à inscrit crée une nouveauté', async () => {
    const state = seedDemo(() => NOW);
    const api = createFakeApi(state);
    state.me = 'u-lea';
    await api.leaveActivity('a-blind');
    expect(state.notifs.find((n) => n.user === 'u-julien' && n.kind === 'promoted')).toBeTruthy();
  });
});
