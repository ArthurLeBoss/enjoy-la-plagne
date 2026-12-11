import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';

beforeEach(() => setFlagOverrides({}));

function withFreePeople() {
  const state = seedDemo(() => NOW);
  for (const [id, level] of [['u-lea', 'intermediate'], ['u-tom', 'intermediate'], ['u-sam', 'intermediate']] as const) {
    const p = state.profiles.find((x) => x.id === id);
    if (p) p.level = level;
    state.avail.push({ user: id, day: '2026-12-08' });
  }
  state.availVisible.add('u-lea');
  state.availVisible.add('u-tom'); // u-sam a des dispos mais n'a pas choisi d'être visible
  const marie = state.profiles.find((x) => x.id === 'u-marie');
  if (marie) marie.level = 'intermediate';
  return state;
}

describe('J11 · dispos (drapeau V2)', () => {
  it('drapeau éteint : pas d’onglet Dispos, pas de route', async () => {
    await mountV1({ path: '/dispos', as: 'marie.v' });
    expect(await screen.findByText("Cette page n'existe pas.")).toBeInTheDocument();
    expect(document.querySelector('.bottom-nav')?.textContent).not.toContain('Dispos');
  });

  it('privé par défaut ; se rendre visible demande un consentement explicite', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/dispos', as: 'marie.v', flags: { v2Availability: true } });
    const toggle = await screen.findByRole('switch', { name: /Me rendre visible/ });
    expect(toggle).not.toBeChecked();
    await u.click(screen.getByRole('button', { name: 'mar. 8 déc.' }));
    expect(state.avail).toContainEqual({ user: 'u-marie', day: '2026-12-08' });
    expect(state.availVisible.has('u-marie')).toBe(false);
    await u.click(toggle);
    const dlg = screen.getByRole('dialog', { name: 'Te rendre visible ?' });
    await u.click(within(dlg).getByRole('button', { name: 'Non, rester privé' }));
    expect(state.availVisible.has('u-marie')).toBe(false);
    await u.click(screen.getByRole('switch', { name: /Me rendre visible/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Oui, me rendre visible' }));
    expect(state.availVisible.has('u-marie')).toBe(true);
  });

  it('« qui est libre » ne montre que les personnes visibles', async () => {
    await mountV1({ path: '/dispos', as: 'marie.v', state: withFreePeople(), flags: { v2Availability: true } });
    expect(await screen.findByText('lea_snow')).toBeInTheDocument();
    expect(screen.getByText('tom.b')).toBeInTheDocument();
    expect(screen.queryByText('sam.cuisine')).toBeNull();
  });
});

describe('J12 · suggestions (drapeau V2)', () => {
  it('« 2 personnes de ton niveau sont libres demain » et préremplit la date', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/', as: 'marie.v', state: withFreePeople(), flags: { v2Suggestions: true } });
    expect(await screen.findByText('2 personnes de ton niveau sont libres demain')).toBeInTheDocument();
    await u.click(screen.getByRole('link', { name: 'Proposer une sortie' }));
    expect(await screen.findByRole('radio', { name: 'Demain', checked: true })).toBeInTheDocument();
  });

  it('drapeau éteint : aucune suggestion', async () => {
    await mountV1({ path: '/', as: 'marie.v', state: withFreePeople() });
    await screen.findByRole('heading', { name: /Seul·e ce soir/ });
    expect(screen.queryByText(/sont libres/)).toBeNull();
  });
});
