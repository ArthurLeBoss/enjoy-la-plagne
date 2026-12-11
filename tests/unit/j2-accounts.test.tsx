import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1 } from './harness';
import { setFlagOverrides } from '../../src/flags';

beforeEach(() => setFlagOverrides({}));

async function fillAccount(u: ReturnType<typeof userEvent.setup>, pseudo: string) {
  await u.type(screen.getByLabelText('Pseudo'), pseudo);
  await u.click(screen.getByRole('checkbox', { name: "J'ai 18 ans ou plus" }));
}

describe('J2 · comptes', () => {
  it('crée un compte en un écran, affiche le code une fois, puis revient à l’action', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/profil' });
    await u.click(screen.getByRole('link', { name: 'Créer mon compte' }));
    expect(await screen.findByText('Un pseudo, ta zone, et c\'est parti. Pas d\'email, pas de numéro.')).toBeInTheDocument();
    // Aucun champ de donnée personnelle.
    expect(screen.queryByLabelText(/mail|téléphone|numéro|âge|employeur/i)).toBeNull();
    await screen.findByLabelText('Pseudo');
    await fillAccount(u, 'marie.lp');
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    const code = await screen.findByTestId('recovery-code');
    const shown = within(code).getAllByText(/^[A-Z0-9]$/).map((n) => n.textContent).join('');
    expect(shown).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    const cont = screen.getByRole('button', { name: 'Continuer' });
    expect(cont).toBeDisabled();
    await u.click(screen.getByRole('checkbox', { name: "Je l'ai noté" }));
    await u.click(cont);
    expect(await screen.findByRole('heading', { name: 'marie.lp' })).toBeInTheDocument();
    expect(state.profiles.find((p) => p.pseudo === 'marie.lp')?.status).toBe('seasonal');
  });

  it('pseudo déjà pris : explique et propose deux pseudos libres', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/compte/nouveau' });
    await fillAccount(u, 'marco.bp');
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(await screen.findByText(/marco\.bp est déjà pris\. Essaie marco\.bp2 ou marco\.bp73\./)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'marco.bp2' }));
    expect(screen.getByLabelText('Pseudo')).toHaveValue('marco.bp2');
  });

  it('refuse sans la case 18 ans ou plus', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/compte/nouveau' });
    await u.type(screen.getByLabelText('Pseudo'), 'jeune');
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(await screen.findByText("Coche cette case pour continuer. L'app est réservée aux adultes.")).toBeInTheDocument();
  });

  it('vacancier : dates obligatoires, 3 semaines au plus', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/compte/nouveau' });
    await fillAccount(u, 'jake2');
    await u.click(screen.getByRole('radio', { name: 'Vacancier·e' }));
    const to = screen.getByLabelText('Départ');
    await u.clear(to);
    await u.type(to, '2027-02-01');
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(await screen.findByText('Ton séjour dépasse 3 semaines. Raccourcis les dates.')).toBeInTheDocument();
  });

  it('pseudo + code retrouvent le compte sur un autre appareil', async () => {
    const u = userEvent.setup();
    const { api, state } = await mountV1({ path: '/profil', as: 'marie.v' });
    const code = await api.regenerateRecoveryCode();
    await api.signOut(); // « autre navigateur » : plus de session
    await u.click(await screen.findByRole('link', { name: 'Retrouver mon compte' }));
    await u.type(await screen.findByLabelText('Pseudo'), 'marie.v');
    await u.type(screen.getByLabelText('Code de récupération'), code.toLowerCase());
    await u.click(screen.getByRole('button', { name: 'Retrouver mon compte' }));
    expect(await screen.findByText('Compte retrouvé. Bon retour !')).toBeInTheDocument();
    expect(state.me).toBe('u-marie');
  });

  it('5 erreurs de suite bloquent la tentative', async () => {
    const u = userEvent.setup();
    const { api } = await mountV1({ path: '/profil', as: 'marie.v' });
    await api.regenerateRecoveryCode();
    await api.signOut();
    await u.click(await screen.findByRole('link', { name: 'Retrouver mon compte' }));
    await u.type(await screen.findByLabelText('Pseudo'), 'marie.v');
    const field = screen.getByLabelText('Code de récupération');
    for (let i = 0; i < 5; i++) {
      await u.clear(field);
      await u.type(field, 'ZZZZZZZZ');
      await u.click(screen.getByRole('button', { name: 'Retrouver mon compte' }));
    }
    expect(await screen.findByText("Trop d'essais. Réessaie dans 15 minutes.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retrouver mon compte' })).toBeDisabled();
  });

  it('supprimer le compte efface tout et revient sans compte', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/profil', as: 'lea_snow' });
    await u.click(await screen.findByRole('button', { name: /Supprimer mon compte/ }));
    await u.click(screen.getByRole('button', { name: 'Supprimer pour de bon' }));
    expect(await screen.findByRole('heading', { name: /Seul·e ce soir/ })).toBeInTheDocument();
    expect(state.profiles.some((p) => p.pseudo === 'lea_snow')).toBe(false);
    expect(state.messages.some((m) => m.author_id === 'u-lea')).toBe(false);
    expect(state.activities.some((a) => a.creator_id === 'u-lea')).toBe(false);
  });

  it('profil vacancier : dates affichées, pas de bouton Créer', async () => {
    await mountV1({ path: '/profil', as: 'jake_uk' });
    expect(await screen.findByText(/Vacancier·e jusqu'au/)).toBeInTheDocument();
    expect(screen.getByText('Tu peux rejoindre des activités et discuter. Créer est réservé aux saisonniers.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Créer' })).toBeNull();
  });
});
