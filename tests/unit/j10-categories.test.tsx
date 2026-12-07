import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';
import { slugify } from '../../src/features/moderation/CategoriesAdmin';

beforeEach(() => setFlagOverrides({}));

describe('J10 · catégories gérées par un admin (drapeau)', () => {
  it('drapeau éteint : pas d’onglet Catégories, liste fixe', async () => {
    await mountV1({ path: '/admin', as: 'modo.enjoy' });
    await screen.findByRole('tab', { name: 'FAQ' });
    expect(screen.queryByRole('tab', { name: 'Catégories' })).toBeNull();
  });

  it('un admin ajoute une catégorie : elle apparaît dans les filtres et le formulaire sans modifier le code', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    const { unmount } = await mountV1({ path: '/admin', as: 'modo.enjoy', state, flags: { v15Categories: true } });
    await u.click(await screen.findByRole('tab', { name: 'Catégories' }));
    await u.click(screen.getByRole('button', { name: 'Ajouter une catégorie' }));
    const dlg = screen.getByRole('dialog');
    await u.type(within(dlg).getByLabelText('Nom en français'), 'Yoga');
    await u.type(within(dlg).getByLabelText('Nom en anglais'), 'Yoga');
    await u.click(within(dlg).getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Yoga · Yoga')).toBeInTheDocument();
    unmount();
    await mountV1({ path: '/activites', as: 'marie.v', state, flags: { v15Categories: true } });
    expect((await screen.findAllByRole('button', { name: /Yoga/ })).length).toBeGreaterThan(0);
    // Les anciennes activités gardent leur catégorie.
    expect(within(await screen.findByRole('link', { name: /Première trace avant le service/ })).getByText('Ski / snow')).toBeInTheDocument();
  });

  it('désactiver une catégorie la retire des choix, pas des anciennes sorties', async () => {
    const state = seedDemo(() => NOW);
    const ski = state.categories.find((c) => c.id === 'ski');
    if (ski) ski.active = false;
    await mountV1({ path: '/activites/nouvelle', as: 'marie.v', state, flags: { v15Categories: true } });
    await screen.findByLabelText('Titre');
    expect(screen.queryByRole('radio', { name: /Ski/ })).toBeNull();
    expect(screen.getByRole('radio', { name: /Bar/ })).toBeInTheDocument();
  });

  it('identifiant dérivé du nom', () => {
    expect(slugify('Soirées à thème !')).toBe('soirees-a-theme');
  });
});
