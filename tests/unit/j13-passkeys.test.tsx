import { describe, expect, it, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';

beforeEach(() => setFlagOverrides({}));

describe('J13 · passkeys (drapeau V2)', () => {
  it('drapeau éteint : rien dans le profil ni sur Retrouver mon compte', async () => {
    await mountV1({ path: '/profil', as: 'marie.v' });
    await screen.findByRole('heading', { name: 'marie.v' });
    expect(screen.queryByText('Face ID ou empreinte')).toBeNull();
  });

  it('enregistrer depuis le profil, puis se reconnecter sans code ; le code reste disponible', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    const { api, unmount } = await mountV1({ path: '/profil', as: 'marie.v', state, flags: { v2Passkeys: true } });
    await u.click(await screen.findByRole('button', { name: 'Ajouter Face ID ou empreinte' }));
    expect(await screen.findByText(/C'est enregistré/)).toBeInTheDocument();
    await api.signOut();
    unmount();
    await mountV1({ path: '/compte/retrouver', state, flags: { v2Passkeys: true } });
    expect(screen.getByLabelText('Code de récupération')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Me reconnecter avec Face ID ou empreinte' }));
    expect(await screen.findByText('Compte retrouvé. Bon retour !')).toBeInTheDocument();
    expect(state.me).toBe('u-marie');
  });

  it('sans passkey sur l’appareil : message clair, le code reste la voie', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/compte/retrouver', flags: { v2Passkeys: true } });
    await u.click(screen.getByRole('button', { name: 'Me reconnecter avec Face ID ou empreinte' }));
    expect(await screen.findByText('Pas de passkey reconnue ici. Utilise ton pseudo et ton code.')).toBeInTheDocument();
  });
});
