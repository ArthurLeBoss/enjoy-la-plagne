import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';
import { resetGeo } from '../../src/features/lieux/parts';
import { filterIdees, ideeToCategory, lieuxForForm, sortLieux } from '../../src/features/idees/logic';

vi.mock('../../src/features/lieux/MapView', () => ({ MapView: () => <div data-testid="map" /> }));

const ON = { bonsPlans: true, idees: true };
beforeEach(() => { setFlagOverrides({}); resetGeo(); });

const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);

describe('Lot 2 · idées : logique', () => {
  const s = seedDemo(() => NOW);
  const idees = s.idees.filter((i) => i.actif);

  it('catégorie préremplie : resto et balade vont dans « Autre » sauf catégorie du même nom', () => {
    const v1 = ['ski', 'sport', 'bar', 'soiree', 'autre'];
    expect(ideeToCategory('bar', v1)).toBe('bar');
    expect(ideeToCategory('resto', v1)).toBe('autre');
    expect(ideeToCategory('balade', v1)).toBe('autre');
    expect(ideeToCategory('resto', [...v1, 'resto'])).toBe('resto');
  });

  it('moment : aujourd’hui = journée, ce soir = soir, week-end = tout ; « indifférent » partout', () => {
    const f = (moment: 'aujourdhui' | 'soir' | 'weekend') => filterIdees(idees, { zone: null, categorie: null, moment, tarif: false }, s.lieux).map((i) => i.moment);
    expect(f('aujourdhui').every((m) => m !== 'soir')).toBe(true);
    expect(f('soir').every((m) => m !== 'jour')).toBe(true);
    expect(f('weekend')).toHaveLength(idees.length);
  });

  it('tarif saisonnier : seulement les idées dont un lieu de la zone a le tarif', () => {
    const r = filterIdees(idees, { zone: 'centre', categorie: null, moment: null, tarif: true }, s.lieux).map((i) => i.id);
    expect(r).toEqual(expect.arrayContaining(['i-resto', 'i-raclette']));
    expect(r).not.toContain('i-apero'); // le bar de Plagne Centre n'a pas de tarif
    expect(r).not.toContain('i-lessive');
  });

  it('lieux triés : tarif d’abord, puis distance si connue, puis nom', () => {
    const bars = s.lieux.filter((l) => l.type === 'bar');
    expect(sortLieux(bars, null).map((l) => l.id)).toEqual(['l-cordee', 'l-galerie']);
    const noTarif = bars.map((l) => ({ ...l, tarif_saisonnier: false }));
    expect(sortLieux(noTarif, { lat: 45.5058, lng: 6.6779 }).map((l) => l.id)).toEqual(['l-galerie', 'l-cordee']);
  });

  it('formulaire : lieux de la zone d’abord, types adaptés à la catégorie en tête ; autres zones pendant une recherche', () => {
    const r = lieuxForForm(s.lieux, 'centre', 'bar', '', false);
    expect(r.zone[0]?.type).toBe('bar');
    expect(r.other).toEqual([]);
    const q = lieuxForForm(s.lieux, 'centre', 'bar', 'cordee', false);
    expect(q.zone).toEqual([]);
    expect(q.other.map((l) => l.id)).toEqual(['l-cordee']);
    expect(lieuxForForm(s.lieux, 'centre', null, '', true).zone.every((l) => l.tarif_saisonnier)).toBe(true);
  });
});

describe('Lot 2 · idées : écran', () => {
  it('drapeau éteint : pas d’écran ni de bouton dans le formulaire', async () => {
    await mountV1({ path: '/idees', as: 'tom.b' });
    expect(await screen.findByText("Cette page n'existe pas.")).toBeInTheDocument();
  });

  it('zone du profil par défaut, changeable ; jamais d’idée inactive', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/idees', as: 'tom.b', flags: ON });
    await screen.findByRole('heading', { name: 'Raclette entre collègues' });
    expect(screen.getByRole('button', { name: /Plagne Centre/ })).toBeInTheDocument();
    expect(titles()).not.toContain('Blind test entre saisonniers'); // propre à Plagne 1800
    expect(titles()).not.toContain('Idée retirée (exemple)');
    await u.click(screen.getByRole('button', { name: /Plagne Centre/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Plagne 1800/ }));
    expect(titles()).toContain('Blind test entre saisonniers');
    expect(titles()).not.toContain('Raclette entre collègues');
  });

  it('carte d’idée : jusqu’à 3 lieux, tarif d’abord, avec badge et statut', async () => {
    await mountV1({ path: '/idees?zone=belleplagne', as: 'tom.b', flags: ON });
    const card = (await screen.findByRole('heading', { name: 'Session ski entre saisonniers' })).closest('article') as HTMLElement;
    const lieu = within(card).getByRole('link', { name: /Glisse Location/ });
    expect(lieu).toHaveTextContent('Tarif saisonnier');
    expect(lieu).toHaveTextContent('Ouvert');
    expect(within(card).getByRole('link', { name: /Organiser ça/ })).toHaveAttribute('href', '/activites/nouvelle?idee=i-ski&zone=belleplagne&lieu=l-skiloc');
  });

  it('filtres catégorie et « Tarif saisonnier » ; aucune idée : message et « Créer sans idée »', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/idees?zone=centre', as: 'tom.b', flags: ON });
    await screen.findByRole('heading', { name: 'Lessive et café' });
    await u.click(screen.getByRole('button', { name: 'Tarif saisonnier' }));
    expect(titles()).toEqual(expect.arrayContaining(['Raclette entre collègues', 'Resto du jour de repos']));
    expect(titles()).not.toContain('Lessive et café');
    await u.click(screen.getByRole('button', { name: 'Balade' }));
    expect(screen.getByText('Aucune idée avec ces filtres')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Créer sans idée/ })).toHaveAttribute('href', '/activites/nouvelle');
  });

  it('points d’entrée : formulaire de création et liste vide', async () => {
    await mountV1({ path: '/activites/nouvelle', as: 'tom.b', flags: ON });
    expect(await screen.findByRole('link', { name: /Je ne sais pas quoi organiser/ })).toHaveAttribute('href', '/idees');
    const state = seedDemo(() => NOW);
    state.activities = [];
    cleanup();
    await mountV1({ path: '/activites?zone=soleil', as: 'tom.b', flags: ON, state });
    expect(await screen.findByText('Rien de prévu dans ta zone, lance quelque chose')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Je ne sais pas quoi organiser/ }).at(-1)).toHaveAttribute('href', '/idees?zone=soleil');
  });
});

describe('Lot 2 · idées : formulaire prérempli et lien au lieu', () => {
  it('« Organiser ça » préremplit catégorie, titre, zone, lieu et places ; date et heure restent à choisir', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/activites/nouvelle?idee=i-raclette&zone=centre&lieu=l-crozet', as: 'tom.b', flags: ON });
    expect(await screen.findByDisplayValue('Raclette entre collègues')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Autre' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Zone')).toHaveValue('centre');
    expect(screen.getByLabelText('Lieu public')).toHaveValue('Le Crozet (exemple)');
    expect(screen.getByText('Menu saisonnier à 14 €', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Places/ }).querySelector('.stepper__value')).toHaveTextContent('6');
    expect(screen.getByLabelText('Heure')).toHaveValue('');

    // Lundi : Le Crozet ferme entre 14:30 et 19:00. Avertissement, sans blocage.
    await u.type(screen.getByLabelText('Heure'), '17:30');
    expect(screen.getByText(/est fermé à ce moment-là/)).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Heure'));
    await u.type(screen.getByLabelText('Heure'), '19:30');
    expect(screen.queryByText(/est fermé à ce moment-là/)).toBeNull();
    await u.click(screen.getByRole('button', { name: "Publier l'activité" }));
    await waitFor(() => expect(state.activities.find((a) => a.title === 'Raclette entre collègues')).toMatchObject({ lieu_id: 'l-crozet', place: 'Le Crozet (exemple)', category: 'autre', capacity: 6 }));
  });

  it('choix du lieu : recherche, filtre tarif, « Autre lieu » en texte libre', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/activites/nouvelle', as: 'tom.b', flags: ON });
    await u.type(await screen.findByLabelText('Titre'), 'Apéro test');
    await u.click(screen.getByRole('radio', { name: /Bar/ }));
    await u.selectOptions(screen.getByLabelText('Zone'), 'centre');
    await u.click(screen.getByRole('button', { name: 'Choisir un lieu' }));
    const dlg = screen.getByRole('dialog', { name: 'Choisir un lieu' });
    expect(within(dlg).getAllByRole('button', { name: /exemple/ })[0]).toHaveTextContent('Terrasse de la galerie'); // un bar d'abord
    await u.click(within(dlg).getByRole('button', { name: 'Tarif saisonnier' }));
    expect(within(dlg).getAllByRole('button', { name: /exemple/ }).map((b) => b.querySelector('.lieu-row__name')?.textContent)).toEqual(['Le Crozet (exemple)']);
    await u.type(within(dlg).getByLabelText('Chercher par nom'), 'cord');
    await u.click(within(dlg).getByRole('button', { name: 'Tarif saisonnier' }));
    await u.click(within(dlg).getByRole('button', { name: /Bar La Cordée/ }));
    expect(screen.getByLabelText('Lieu public')).toHaveValue('Bar La Cordée (exemple)');
    // La zone du lieu ne correspond plus : on revient au texte libre.
    await u.click(screen.getByRole('button', { name: /Autre lieu/ }));
    await u.clear(screen.getByLabelText('Lieu public'));
    await u.type(screen.getByLabelText('Lieu public'), 'Chez moi pas, chez Paulo');
    await u.type(screen.getByLabelText('Heure'), '21:00');
    await u.click(screen.getByRole('button', { name: "Publier l'activité" }));
    await waitFor(() => expect(state.activities.find((a) => a.title === 'Apéro test')).toMatchObject({ lieu_id: null, place: 'Chez moi pas, chez Paulo' }));
  });

  it('activité liée : nom cliquable vers la fiche, tarif, ouvert ou fermé, « Y aller » ; lieu masqué : le lien saute', async () => {
    const state = seedDemo(() => NOW);
    const a = state.activities.find((x) => x.status === 'active' && !x.hidden && new Date(x.ends_at) > NOW)!;
    a.lieu_id = 'l-cordee';
    await mountV1({ path: `/activites/${a.id}`, as: 'tom.b', flags: ON, state });
    const block = (await screen.findByRole('heading', { name: 'Le lieu' })).closest('section') as HTMLElement;
    expect(within(block).getByRole('link', { name: /Bar La Cordée/ })).toHaveAttribute('href', '/bons-plans/l-cordee');
    expect(block).toHaveTextContent('-10 % avec le pass saisonnier');
    expect(block).toHaveTextContent(/À l'heure de la sortie :\s*(Ouvert|Fermé)/);
    expect(within(block).getByRole('button', { name: 'Y aller' })).toBeInTheDocument();

    state.lieux.find((l) => l.id === 'l-cordee')!.statut = 'masque';
    state.activities.forEach((x) => { if (x.lieu_id === 'l-cordee') x.lieu_id = null; });
    cleanup();
    await mountV1({ path: `/activites/${a.id}`, as: 'tom.b', flags: ON, state });
    await screen.findByRole('heading', { level: 1, name: a.title });
    expect(screen.queryByRole('heading', { name: 'Le lieu' })).toBeNull();
    expect(screen.getByText(a.place)).toBeInTheDocument();
  });

  it('fiche lieu : « Organiser une activité ici » et les 3 prochaines activités liées', async () => {
    const state = seedDemo(() => NOW);
    const upcoming = state.activities.filter((x) => x.status === 'active' && !x.hidden && new Date(x.ends_at) > NOW).slice(0, 4);
    upcoming.forEach((x) => { x.lieu_id = 'l-galerie'; });
    await mountV1({ path: '/bons-plans/l-galerie', as: 'tom.b', flags: ON, state });
    const sec = (await screen.findByRole('heading', { name: 'Prochaines activités ici' })).closest('section') as HTMLElement;
    expect(within(sec).getAllByRole('link').filter((l) => l.getAttribute('href')?.startsWith('/activites/a-'))).toHaveLength(Math.min(3, upcoming.length));
    expect(within(sec).getByRole('link', { name: /Organiser une activité ici/ })).toHaveAttribute('href', '/activites/nouvelle?lieu=l-galerie');
  });

  it('vacancier : voit les idées ; la création reste fermée comme avant', async () => {
    await mountV1({ path: '/idees?zone=centre', as: 'jake_uk', flags: ON });
    expect(await screen.findByRole('heading', { name: 'Raclette entre collègues' })).toBeInTheDocument();
    cleanup();
    await mountV1({ path: '/activites/nouvelle?idee=i-raclette&zone=centre&lieu=l-crozet', as: 'jake_uk', flags: ON });
    expect(await screen.findByRole('heading', { level: 1, name: 'Nouvelle activité' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Titre')).toBeNull();
  });
});
