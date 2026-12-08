import { describe, expect, it, beforeEach, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1 } from './harness';
import { setFlagOverrides } from '../../src/flags';

beforeEach(() => setFlagOverrides({}));

describe('J3 · liste des activités', () => {
  it('regroupe par jour, affiche les états des cartes', async () => {
    await mountV1({ path: '/activites' });
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui · lun. 7 déc.'.replace('’', "'") })).toBeInTheDocument();
    const today = screen.getByRole('region', { name: "Aujourd'hui · lun. 7 déc." });
    const blind = within(today).getByRole('link', { name: /Blind test au bar La Cordée/ });
    expect(within(blind).getByText('Complet')).toBeInTheDocument();
    expect(within(blind).getByText("Liste d'attente ouverte")).toBeInTheDocument();
    const rando = screen.getByRole('link', { name: /Rando à la frontale/ });
    expect(within(rando).getByText('Saisonniers')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Foot en salle/ })).getByText('Annulée')).toBeInTheDocument();
  });

  it('une activité passée disparaît de la liste', async () => {
    const { state, unmount } = await mountV1({ path: '/activites' });
    expect(await screen.findByRole('link', { name: /Luge de nuit/ })).toBeInTheDocument();
    unmount();
    const luge = state.activities.find((a) => a.id === 'a-luge');
    if (luge) { luge.starts_at = '2026-12-07T12:00:00Z'; luge.ends_at = '2026-12-07T14:00:00Z'; }
    await mountV1({ path: '/activites', state });
    expect(await screen.findAllByRole('link', { name: /Apéro de fin de service/ })).not.toHaveLength(0);
    expect(screen.queryAllByRole('link', { name: /Luge de nuit/ })).toHaveLength(0);
  });

  it('filtre par catégorie et propose d’effacer les filtres', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/activites' });
    await screen.findAllByRole('link', { name: /Apéro de fin de service/ });
    await u.click(screen.getAllByRole('button', { name: /^Bar/ })[0] as HTMLElement);
    expect(await screen.findByText('1 sortie')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(await screen.findByText(/sorties$/)).toBeInTheDocument();
  });

  it('état vide : invite à créer', async () => {
    await mountV1({ path: '/activites?zone=montalbert' });
    expect(await screen.findByText("Rien de prévu ici pour l'instant.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer une activité' })).toBeInTheDocument();
  });
});

describe('J3 · détail et Je viens', () => {
  it('sans compte : Je viens ouvre la création de compte', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/activites/a-trace' });
    expect(await screen.findByText('3 inscrits · chat du groupe')).toBeInTheDocument();
    expect(screen.getAllByText('Juste un pseudo, rien d\'autre.').length).toBeGreaterThan(0);
    await u.click(screen.getAllByRole('button', { name: 'Je viens' })[0] as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Ton compte' })).toBeInTheDocument();
  });

  it('inscription : participants, lien externe, chat ; puis sortie', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/activites/a-trace', as: 'marie.v' });
    await u.click((await screen.findAllByRole('button', { name: 'Je viens' }))[0] as HTMLElement);
    expect(await screen.findByText(/Qui vient · 4 sur 6/)).toBeInTheDocument();
    expect(screen.getByText('marie.v · toi')).toBeInTheDocument();
    expect(screen.getByText('marco.bp · organise')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Ouvrir le chat/ }).length).toBeGreaterThan(0);
    await u.click(screen.getByRole('button', { name: 'Ouvrir le lien' }));
    expect(screen.getByRole('dialog', { name: 'Tu quittes Enjoy' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Annuler' }));
    await u.click(screen.getAllByRole('button', { name: 'Je ne viens plus' })[0] as HTMLElement);
    expect(await screen.findByText('3 inscrits · chat du groupe')).toBeInTheDocument();
  });

  it('complet : liste d’attente avec rang, puis passage automatique', async () => {
    const u = userEvent.setup();
    const { api, state } = await mountV1({ path: '/activites/a-blind', as: 'marie.v' });
    await u.click((await screen.findAllByRole('button', { name: "Rejoindre la liste d'attente" }))[0] as HTMLElement);
    expect(await screen.findByText("Liste d'attente · tu es 3e")).toBeInTheDocument();
    expect(screen.getByText('Si une place se libère, tu passes inscrit tout seul. Tu le verras ici.')).toBeInTheDocument();
    // Deux places se libèrent : julien puis nico passent, marie reste 1re en attente.
    state.me = 'u-lea'; await api.leaveActivity('a-blind');
    state.me = 'u-sam'; await api.leaveActivity('a-blind');
    state.me = 'u-tom'; // l'organisateur reste
    state.me = 'u-julien'; await api.leaveActivity('a-blind');
    expect(state.members.find((m) => m.activity_id === 'a-blind' && m.user_id === 'u-marie')?.state).toBe('going');
  });

  it('annulée : motif affiché, plus de Je viens', async () => {
    await mountV1({ path: '/activites/a-foot', as: 'marie.v' });
    expect(await screen.findByText('Sortie annulée')).toBeInTheDocument();
    expect(screen.getByText(/Salle prise ce soir-là/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Je viens' })).toBeNull();
  });

  it('réservée aux saisonniers : un vacancier lit mais ne rejoint pas', async () => {
    await mountV1({ path: '/activites/a-rando', as: 'jake_uk' });
    expect(await screen.findByText('Ton compte vacancier peut la lire, pas la rejoindre.')).toBeInTheDocument();
    for (const b of screen.getAllByRole('button', { name: 'Je viens' })) expect(b).toBeDisabled();
  });

  it("l'organisateur annule avec un motif, puis peut refaire la sortie", async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/activites/a-trace', as: 'marco.bp' });
    await u.click((await screen.findAllByRole('button', { name: 'Annuler la sortie' }))[0] as HTMLElement);
    await u.type(screen.getByLabelText(/Un mot pour les inscrits/), 'Trop de vent annoncé demain matin.');
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler la sortie' }));
    expect(await screen.findByText(/Trop de vent annoncé demain matin/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Refaire cette sortie' }));
    expect(await screen.findByDisplayValue('Première trace avant le service')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Front de neige')).toBeInTheDocument();
  });
});

describe('J3 · créer une activité', () => {
  it('erreurs de saisie listées et liées aux champs', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/activites/nouvelle', as: 'marie.v' });
    await u.click(await screen.findByRole('button', { name: "Publier l'activité" }));
    expect(screen.getByText('4 champs à corriger.')).toBeInTheDocument();
    expect(screen.getByLabelText('Titre')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Donne un titre à ta sortie.')).toBeInTheDocument();
    expect(screen.getByText('Indique un lieu public.')).toBeInTheDocument();
  });

  it('crée une sortie en un écran : succès, salon ouvert, organisateur inscrit', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/activites/nouvelle', as: 'marie.v' });
    await u.type(await screen.findByLabelText('Titre'), 'Apéro après le service');
    await u.click(screen.getByRole('radio', { name: /Bar/ }));
    await u.type(screen.getByLabelText('Lieu public'), 'Terrasse de la galerie');
    await u.type(screen.getByLabelText('Heure'), '19:00');
    await u.click(screen.getByRole('button', { name: "Publier l'activité" }));
    expect(await screen.findByRole('heading', { name: "C'est en ligne !" })).toBeInTheDocument();
    const a = state.activities.find((x) => x.title === 'Apéro après le service');
    expect(a).toMatchObject({ category: 'bar', capacity: 8, starts_at: '2026-12-07T18:00:00.000Z', ends_at: '2026-12-07T22:00:00.000Z' });
    expect(state.members.filter((m) => m.activity_id === a?.id).map((m) => m.user_id)).toEqual(['u-marie']);
  });

  it('limite de 3 activités : explication et accès à mes activités', async () => {
    const { api, state, unmount } = await mountV1({ path: '/profil', as: 'marco.bp' });
    unmount();
    await api.createActivity({ title: 'Troisième sortie', category: 'bar', zone_id: 'centre', place: 'Bar', starts_at: '2026-12-08T18:00:00Z', ends_at: null, capacity: 8, level: 'all', description: null, external_url: null, visitors_allowed: true, lang: 'fr' });
    await mountV1({ path: '/activites/nouvelle', state });
    expect(await screen.findByText('Tu as déjà 3 activités en cours. Termine ou annule-en une pour en créer une autre.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gérer mes activités' })).toBeInTheDocument();
  });

  it('un vacancier ne voit pas le bouton Créer et ne peut pas créer', async () => {
    await mountV1({ path: '/activites', as: 'jake_uk' });
    await screen.findAllByRole('link', { name: /Apéro de fin de service/ });
    expect(screen.queryByRole('button', { name: 'Créer' })).toBeNull();
  });
});

describe('J3 · zones et accueil', () => {
  it('« Ma zone » est un simple sélecteur : il filtre les sorties du jour', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/' });
    await u.click(await screen.findByRole('button', { name: /Ma zone/ }));
    const sheet = screen.getByRole('dialog', { name: 'Ta zone' });
    await u.click(within(sheet).getByRole('button', { name: /^Belle Plagne/ }));
    expect(await screen.findByRole('heading', { name: 'Aujourd\'hui à Belle Plagne' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Luge de nuit/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Apéro de fin de service/ })).toBeNull();
  });

  it('plus de carte des zones : /zones n’existe plus', async () => {
    await mountV1({ path: '/zones' });
    expect(await screen.findByText("Cette page n'existe pas.")).toBeInTheDocument();
    expect(document.querySelector('.zone-map, [aria-label*="Schéma"]')).toBeNull();
  });

  it('profil : la zone se change dans un sélecteur', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/profil', as: 'marie.v' });
    await u.click(await screen.findByRole('button', { name: /Ta zone/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Plagne Centre/ }));
    await vi.waitFor(() => expect(state.profiles.find((p) => p.id === 'u-marie')?.zone_id).toBe('centre'));
  });

  it('accueil connecté : prochaines sorties et non lus', async () => {
    await mountV1({ path: '/', as: 'marco.bp' });
    expect(await screen.findByText('Salut marco.bp')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Tes prochaines sorties' })).toBeInTheDocument();
    expect(screen.getByText('3 nouveaux messages')).toBeInTheDocument();
  });
});
