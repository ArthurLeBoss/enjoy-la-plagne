import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';

beforeEach(() => setFlagOverrides({}));

function withReports() {
  const state = seedDemo(() => NOW);
  state.messages.push({ id: 'm-spam', activity_id: 'a-apero', author_id: 'u-tom', author: null, kind: 'user', body: 'Forfaits saison à -50 %, contacte-moi en privé sur ce numéro', system_key: null, system_pseudo: null, lang: 'fr', hidden: false, created_at: NOW.toISOString() });
  for (const r of ['u-lea', 'u-marie']) state.reports.push({ reporter: r, type: 'message', id: 'm-spam', reason: 'spam', open: true, at: NOW.toISOString() });
  return state;
}

describe('J6 · modération', () => {
  it('la page est réservée à la modération', async () => {
    await mountV1({ path: '/admin', as: 'marie.v' });
    expect(await screen.findByText('Cette page est réservée à la modération.')).toBeInTheDocument();
  });

  it('liste chargée : masquer garde le contenu, le signalement est traité', async () => {
    const u = userEvent.setup();
    const state = withReports();
    await mountV1({ path: '/admin', as: 'modo.enjoy', state });
    const card = (await screen.findByText(/Forfaits saison à -50 %/)).closest('article') as HTMLElement;
    expect(within(card).getByText('2 signalements')).toBeInTheDocument();
    expect(within(card).getByText('Motif : Spam ou pub')).toBeInTheDocument();
    await u.click(within(card).getByRole('button', { name: 'Masquer' }));
    expect(await screen.findByText('Rien à modérer.')).toBeInTheDocument();
    const m = state.messages.find((x) => x.id === 'm-spam');
    expect(m?.hidden).toBe(true);
    expect(m?.body).toBe('Forfaits saison à -50 %, contacte-moi en privé sur ce numéro');
  });

  it('bannir : admin seulement, avec confirmation', async () => {
    const u = userEvent.setup();
    const state = withReports();
    await mountV1({ path: '/admin', as: 'modo.enjoy', state });
    const card = (await screen.findByText(/Forfaits saison/)).closest('article') as HTMLElement;
    await u.click(within(card).getByRole('button', { name: 'Bannir' }));
    await u.click(within(screen.getByRole('dialog', { name: 'Bannir tom.b ?' })).getByRole('button', { name: 'Bannir' }));
    expect(await screen.findByText('Compte banni. Il ne peut plus rien publier.')).toBeInTheDocument();
    expect(state.profiles.find((p) => p.id === 'u-tom')?.banned_at).toBeTruthy();
  });

  it('un modérateur (non admin) ne voit pas Bannir', async () => {
    const state = withReports();
    const modo = state.profiles.find((p) => p.id === 'u-modo');
    if (modo) modo.role = 'moderator';
    await mountV1({ path: '/admin', as: 'modo.enjoy', state });
    const card = (await screen.findByText(/Forfaits saison/)).closest('article') as HTMLElement;
    expect(within(card).queryByRole('button', { name: 'Bannir' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'Masquer' })).toBeInTheDocument();
  });

  it('FAQ : un admin ajoute et désépingle une entrée', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/admin', as: 'modo.enjoy' });
    await u.click(await screen.findByRole('tab', { name: 'FAQ' }));
    await u.click(screen.getByRole('button', { name: 'Ajouter une entrée' }));
    const dlg = screen.getByRole('dialog');
    await u.type(within(dlg).getByLabelText('Question'), 'Où laver son linge le dimanche ?');
    await u.type(within(dlg).getByLabelText('Réponse'), 'À la laverie de la galerie, Plagne Centre.');
    await u.click(within(dlg).getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Où laver son linge le dimanche ?')).toBeInTheDocument();
    const row = screen.getByText('Les navettes entre stations sont payantes ?').closest('.list-row') as HTMLElement;
    await u.click(within(row).getByRole('button', { name: 'Désépingler' }));
    expect(await screen.findByText('Entrée désépinglée.')).toBeInTheDocument();
    expect(state.faq.find((f) => f.question.startsWith('Les navettes'))?.pinned).toBe(false);
  });

  it('un compte banni lit tout mais ne publie plus', async () => {
    const state = seedDemo(() => NOW);
    const p = state.profiles.find((x) => x.pseudo === 'marie.v');
    if (p) p.banned_at = NOW.toISOString();
    await mountV1({ path: '/activites/a-trace', as: 'marie.v', state });
    await screen.findAllByText('Première trace avant le service');
    const join = screen.queryAllByRole('button', { name: 'Je viens' });
    if (join.length) {
      await userEvent.setup().click(join[0] as HTMLElement);
      expect(await screen.findByText('Ton compte ne permet pas de faire ça.')).toBeInTheDocument();
    }
    expect(state.members.some((m) => m.user_id === 'u-marie' && m.activity_id === 'a-trace')).toBe(false);
  });
});

describe('E15 · compte vacancier expiré', () => {
  function expired() {
    const state = seedDemo(() => NOW);
    const p = state.profiles.find((x) => x.pseudo === 'jake_uk');
    if (p) { p.stay_from = '2026-11-28'; p.stay_to = '2026-12-04'; }
    return state;
  }
  it('activité : bandeau et bouton désactivé avec explication', async () => {
    await mountV1({ path: '/activites/a-apero', as: 'jake_uk', state: expired() });
    expect((await screen.findAllByText('Ton séjour est terminé : tu peux tout consulter, mais plus publier.')).length).toBeGreaterThan(0);
    for (const b of screen.getAllByRole('button', { name: 'Je viens' })) expect(b).toBeDisabled();
    expect(screen.getAllByText('Séjour terminé').length).toBeGreaterThan(0);
  });
  it('questions : bandeau, lecture possible', async () => {
    await mountV1({ path: '/questions', as: 'jake_uk', state: expired() });
    expect(await screen.findByText('Ton séjour est terminé : tu peux tout consulter, mais plus publier.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Dernière navette/ })).toBeInTheDocument();
  });
});
