import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';
import { resetGeo } from '../../src/features/lieux/parts';
import { copyDay } from '../../src/features/lieux/HoursEditor';
import { filterLieux } from '../../src/features/lieux/LieuxPage';
import type { MapPoint } from '../../src/features/lieux/MapView';

// La carte (WebGL) n'existe pas dans jsdom : on la remplace par des boutons, un par marqueur.
vi.mock('../../src/features/lieux/MapView', () => ({
  MapView: (p: { points?: MapPoint[]; onSelect?: (id: string) => void; onPick?: (x: { lat: number; lng: number }) => void; me?: unknown }) => (
    <div data-testid="map" data-me={p.me ? 'oui' : 'non'}>
      {(p.points ?? []).map((x) => <button key={x.id} type="button" onClick={() => p.onSelect?.(x.id)}>marqueur {x.label}</button>)}
      {p.onPick ? <button type="button" onClick={() => p.onPick?.({ lat: 45.5101, lng: 6.6902 })}>poser le point</button> : null}
    </div>
  )
}));

const ON = { bonsPlans: true };
const STATION_POS = { latitude: 45.5056, longitude: 6.6772 }; // Plagne Centre
const getCurrentPosition = vi.fn();

function mockGeo(result: 'ok' | 'denied' | 'far') {
  getCurrentPosition.mockImplementation((ok: PositionCallback, ko: PositionErrorCallback) => {
    if (result === 'denied') ko({ code: 1, message: 'denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError);
    else ok({ coords: result === 'far' ? { latitude: 45.1885, longitude: 5.7245 } : STATION_POS } as GeolocationPosition);
  });
}

beforeEach(() => {
  setFlagOverrides({});
  resetGeo();
  getCurrentPosition.mockReset();
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
});
afterEach(() => vi.restoreAllMocks());

const rows = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/bons-plans/l-'));

describe('Lot 2 · Bons plans : drapeau et navigation', () => {
  it('drapeau éteint : pas d’onglet, pas de route', async () => {
    await mountV1({ path: '/bons-plans' });
    expect(await screen.findByText("Cette page n'existe pas.")).toBeInTheDocument();
    expect(document.querySelector('.bottom-nav')?.textContent).not.toContain('Bons plans');
  });

  it('drapeau allumé : onglet « Bons plans » ; avec les dispos, cinq onglets au plus', async () => {
    await mountV1({ path: '/', flags: { ...ON, v2Availability: true } });
    const nav = document.querySelector('.bottom-nav') as HTMLElement;
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Accueil', 'Activités', 'Bons plans', 'Questions', 'Profil']);
  });
});

describe('Lot 2 · Bons plans : liste, filtres, badges', () => {
  it('liste les lieux publiés, avec badges ouvert ou fermé et tarif saisonnier', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    state.lieux.push({ ...state.lieux[0]!, id: 'l-prop', nom: 'Proposé caché', statut: 'propose' });
    await mountV1({ path: '/bons-plans', flags: ON, state });
    expect(await screen.findByText('8 lieux')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Voir la liste/ }));
    expect(rows()).toHaveLength(8);
    expect(screen.queryByText('Proposé caché')).toBeNull();
    // Lundi 16h42 : la terrasse est ouverte, Le Crozet est fermé (pause de l'après-midi).
    const crozet = rows().find((r) => r.textContent?.includes('Le Crozet')) as HTMLElement;
    expect(crozet).toHaveTextContent('Fermé');
    expect(crozet).toHaveTextContent('Tarif saisonnier');
    expect(rows().find((r) => r.textContent?.includes('Terrasse'))).toHaveTextContent('Ouvert');
  });

  it('filtres : tarif saisonnier, ouvert maintenant, type, zone (gardés dans l’adresse)', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/bons-plans', flags: ON });
    await u.click(await screen.findByRole('button', { name: /Voir la liste/ }));
    await u.click(screen.getByRole('button', { name: 'Tarif saisonnier' }));
    expect(screen.getByText('3 lieux')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Tarif saisonnier' }));
    await u.click(screen.getByRole('button', { name: 'Ouvert maintenant' }));
    expect(rows().map((r) => r.querySelector('.lieu-row__name')?.textContent)).toEqual([
      'Épicerie du Soleil (exemple)', 'Glisse Location (exemple)', 'Laverie du Centre (exemple)', 'Terrasse de la galerie (exemple)'
    ]);
    await u.click(screen.getByRole('button', { name: 'Ouvert maintenant' }));
    await u.click(screen.getByRole('button', { name: /^Type/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Restaurant' }));
    expect(rows()).toHaveLength(1);
    await u.click(screen.getByRole('button', { name: /^Restaurant/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tous les types' }));
    await u.click(screen.getByRole('button', { name: /^Zone/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Belle Plagne/ }));
    expect(rows()).toHaveLength(2);
    // Les marqueurs de la carte suivent les filtres.
    expect(screen.getAllByRole('button', { name: /^marqueur/ })).toHaveLength(2);
  });

  it('filtre « Ouvert maintenant » : un lieu sans horaires n’y figure pas', () => {
    const s = seedDemo(() => NOW);
    const open = filterLieux(s.lieux, { type: null, zone: null, tarif: false, ouvert: true }, NOW);
    expect(open.find((l) => l.id === 'l-vue')).toBeUndefined();
  });

  it('un appui sur un marqueur montre le lieu sous la carte', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/bons-plans', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'marqueur Bar La Cordée (exemple)' }));
    const panel = screen.getByRole('region', { name: 'Liste des lieux' });
    expect(within(panel).getByRole('link', { name: /Bar La Cordée/ })).toHaveAttribute('href', '/bons-plans/l-cordee');
  });
});

describe('Lot 2 · Bons plans : localisation (dans le navigateur seulement)', () => {
  it('rien n’est demandé au chargement ; sur appui : point « Toi », distances, tri « Les plus proches »', async () => {
    const u = userEvent.setup();
    mockGeo('ok');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const logSpy = vi.spyOn(console, 'log');
    await mountV1({ path: '/bons-plans', flags: ON });
    await screen.findByText('8 lieux');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(screen.getByTestId('map')).toHaveAttribute('data-me', 'non');

    await u.click(screen.getByRole('button', { name: 'Me localiser' }));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('map')).toHaveAttribute('data-me', 'oui');
    await u.click(screen.getByRole('button', { name: /Voir la liste/ }));
    expect(screen.getByRole('button', { name: 'Les plus proches' })).toHaveAttribute('aria-pressed', 'true');
    const first = rows()[0] as HTMLElement;
    expect(first).toHaveTextContent('Terrasse de la galerie');
    expect(first).toHaveTextContent(/· \d+ m/);

    // La position ne quitte pas le navigateur : ni réseau, ni stockage, ni journal.
    expect(fetchSpy).not.toHaveBeenCalled();
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie;
    expect(stored).not.toContain('45.5056');
    expect(logSpy.mock.calls.flat().join(' ')).not.toContain('45.5056');
    expect(window.location.search).not.toContain('45.5');
  });

  it('refus : message clair, la carte et la liste restent utilisables', async () => {
    const u = userEvent.setup();
    mockGeo('denied');
    await mountV1({ path: '/bons-plans', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'Me localiser' }));
    expect(screen.getByText(/Localisation refusée/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Voir la liste/ }));
    expect(rows()).toHaveLength(8);
  });

  it('géolocalisation absente : message, sans erreur', async () => {
    const u = userEvent.setup();
    // @ts-expect-error retrait volontaire pour le test
    delete navigator.geolocation;
    await mountV1({ path: '/bons-plans', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'Me localiser' }));
    expect(screen.getByText(/Position introuvable/)).toBeInTheDocument();
  });

  it('loin de la station : pas de recentrage (pas de point « Toi »), distance affichée', async () => {
    const u = userEvent.setup();
    mockGeo('far');
    await mountV1({ path: '/bons-plans', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'Me localiser' }));
    expect(screen.getByText(/Tu es à \d+ km de la station/)).toBeInTheDocument();
    expect(screen.getByTestId('map')).toHaveAttribute('data-me', 'non');
    await u.click(screen.getByRole('button', { name: /Voir la liste/ }));
    expect(rows()[0]).toHaveTextContent(/\d+ km/);
  });
});

describe('Lot 2 · Bons plans : fiche', () => {
  it('statut en direct, tarif et détail, semaine avec aujourd’hui en avant, note', async () => {
    await mountV1({ path: '/bons-plans/l-crozet', flags: ON });
    expect(await screen.findByRole('heading', { level: 1, name: 'Le Crozet (exemple)' })).toBeInTheDocument();
    expect(screen.getByText('Fermé', { selector: '.tag' })).toBeInTheDocument();
    expect(screen.getByText(/ouvre à 19:00/)).toBeInTheDocument();
    expect(screen.getByText(/Menu saisonnier à 14 €/)).toBeInTheDocument();
    const today = document.querySelector('tr[aria-current="date"]') as HTMLElement;
    expect(today).toHaveTextContent('Lundi');
    expect(today).toHaveTextContent('12:00 à 14:30');
    expect(screen.getByRole('row', { name: /Dimanche/ })).toHaveTextContent('Fermé');
    expect(screen.getByText('Fermé le 25 décembre')).toBeInTheDocument();
  });

  it('ouvert après minuit : la plage de la veille compte', async () => {
    const state = seedDemo(() => NOW);
    const cordee = state.lieux.find((l) => l.id === 'l-cordee')!;
    cordee.horaires = [[], [], [], [], [], [], [['20:00', '17:00']]]; // dimanche 20h jusqu'au lundi 17h
    await mountV1({ path: '/bons-plans/l-cordee', flags: ON, state });
    expect(await screen.findByText(/ferme à 17:00/)).toBeInTheDocument();
    expect(screen.getByText('Ouvert', { selector: '.tag' })).toBeInTheDocument();
  });

  it('« Y aller » : Google Maps à pied, Plans seulement sur iPhone ; accès sous les boutons', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/bons-plans/l-galerie', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'Y aller' }));
    const dlg = screen.getByRole('dialog', { name: /Aller à Terrasse/ });
    expect(within(dlg).getByRole('link', { name: /Google Maps/ })).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=45.5058,6.6779&travelmode=walking');
    expect(within(dlg).queryByRole('link', { name: /Plans/ })).toBeNull();
    expect(dlg).toHaveTextContent('Entrée côté galerie, au niveau -1.');
  });

  it('« Y aller » sur iPhone : Plans en plus', async () => {
    const u = userEvent.setup();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148');
    await mountV1({ path: '/bons-plans/l-galerie', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'Y aller' }));
    expect(screen.getByRole('link', { name: 'Ouvrir dans Plans' })).toHaveAttribute('href', 'https://maps.apple.com/?daddr=45.5058,6.6779&dirflg=w');
  });

  it('« Signaler une erreur » : même circuit de signalement, motifs propres aux lieux', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/bons-plans/l-crozet', as: 'marie.v', flags: ON });
    await u.click(await screen.findByRole('button', { name: 'Signaler une erreur' }));
    const dlg = screen.getByRole('dialog', { name: 'Signaler une erreur' });
    await u.click(within(dlg).getByLabelText(/Info fausse/));
    await u.click(within(dlg).getByRole('button', { name: /Signaler|Envoyer/ }));
    await waitFor(() => expect(state.reports.some((r) => r.type === 'lieu' && r.id === 'l-crozet' && r.reason === 'wrong_info')).toBe(true));
  });
});

describe('Lot 2 · Bons plans : proposer un lieu', () => {
  async function fill(u: ReturnType<typeof userEvent.setup>, nom: string) {
    await u.type(await screen.findByLabelText('Nom du lieu'), nom);
    await u.selectOptions(screen.getByLabelText('Type'), 'restaurant');
    await u.selectOptions(screen.getByLabelText('Zone'), 'centre');
    await u.click(screen.getByRole('button', { name: 'poser le point' }));
  }

  it('saisonnier : la proposition reste « proposée », sans tarif ; pas de champ tarif dans le formulaire', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/bons-plans/proposer', as: 'marie.v', flags: ON });
    await fill(u, 'Chez Jo');
    expect(screen.queryByLabelText(/Tarif saisonnier/)).toBeNull();
    expect(screen.queryByLabelText(/Détail du tarif/)).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Envoyer ma proposition' }));
    await waitFor(() => expect(state.lieux.find((l) => l.nom === 'Chez Jo')).toMatchObject({ statut: 'propose', tarif_saisonnier: false, detail_tarif: null, type: 'restaurant', latitude: 45.5101 }));
    expect(await screen.findByText(/visible après validation/)).toBeInTheDocument();
  });

  it('point obligatoire, horaires facultatifs avec éditeur', async () => {
    const u = userEvent.setup();
    const { state } = await mountV1({ path: '/bons-plans/proposer', as: 'marie.v', flags: ON });
    await u.type(await screen.findByLabelText('Nom du lieu'), 'Sans point');
    await u.selectOptions(screen.getByLabelText('Zone'), 'soleil');
    await u.click(screen.getByRole('button', { name: 'Envoyer ma proposition' }));
    expect(screen.getByText('Place le point sur la carte.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'poser le point' }));
    await u.click(screen.getByRole('switch', { name: /Ajouter les horaires/ }));
    await u.click(within(screen.getByRole('group', { name: 'Dimanche' })).getByRole('checkbox', { name: 'Fermé' }));
    await u.click(screen.getByRole('button', { name: 'Envoyer ma proposition' }));
    await waitFor(() => expect(state.lieux.find((l) => l.nom === 'Sans point')?.horaires?.[6]).toEqual([]));
    expect(state.lieux.find((l) => l.nom === 'Sans point')?.horaires?.[0]).toEqual([['09:00', '18:00']]);
  });

  it('3 propositions par jour au plus', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    const marie = state.profiles.find((p) => p.pseudo === 'marie.v')!;
    for (const n of ['A1', 'A2', 'A3']) state.lieux.push({ ...state.lieux[0]!, id: `x-${n}`, nom: n, statut: 'propose', propose_par: marie.id, created_at: NOW.toISOString() });
    await mountV1({ path: '/bons-plans/proposer', as: 'marie.v', flags: ON, state });
    await fill(u, 'Quatrième');
    await u.click(screen.getByRole('button', { name: 'Envoyer ma proposition' }));
    expect(await screen.findByText(/déjà proposé 3 lieux aujourd'hui/)).toBeInTheDocument();
  });

  it('vacancier : consulte mais ne propose pas', async () => {
    const state = seedDemo(() => NOW);
    const vac = state.profiles.find((p) => p.status === 'visitor')!;
    await mountV1({ path: '/bons-plans', as: vac.pseudo, flags: ON, state });
    await screen.findByText('8 lieux');
    expect(screen.queryByRole('link', { name: 'Proposer' })).toBeNull();
  });

  it('vacancier : la page de proposition le lui explique', async () => {
    const state = seedDemo(() => NOW);
    const vac = state.profiles.find((p) => p.status === 'visitor')!;
    await mountV1({ path: '/bons-plans/proposer', as: vac.pseudo, flags: ON, state });
    expect(await screen.findByText(/Seuls les saisonniers proposent des lieux/)).toBeInTheDocument();
  });
});

describe('Lot 2 · Bons plans : éditeur d’horaires et admin', () => {
  it('copier un jour sur tous les jours, ou sur la semaine (lundi à vendredi)', () => {
    const h = [[['08:00', '18:00']], [], [], [], [], [['10:00', '12:00']], []] as [string, string][][];
    expect(copyDay(h, 0, 'all').every((d) => JSON.stringify(d) === '[["08:00","18:00"]]')).toBe(true);
    const w = copyDay(h, 0, 'week');
    expect(w.slice(0, 5).every((d) => d.length === 1)).toBe(true);
    expect(w[5]).toEqual([['10:00', '12:00']]);
    expect(w[6]).toEqual([]);
  });

  it('admin : valider une proposition, poser le tarif et son détail, masquer, supprimer', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    state.lieux.push({ ...state.lieux[1]!, id: 'l-new', nom: 'Nouveau bar', statut: 'propose', tarif_saisonnier: false });
    await mountV1({ path: '/admin', as: 'modo.enjoy', flags: ON, state });
    await u.click(await screen.findByRole('tab', { name: 'Lieux' }));
    const card = (await screen.findByText('Nouveau bar')).closest('article') as HTMLElement;
    await u.click(within(card).getByRole('button', { name: 'Valider' }));
    await waitFor(() => expect(state.lieux.find((l) => l.id === 'l-new')?.statut).toBe('publie'));

    await u.click(screen.getByRole('button', { name: /^Publiés/ }));
    const pub = (await screen.findByText('Nouveau bar')).closest('article') as HTMLElement;
    await u.click(within(pub).getByRole('button', { name: 'Modifier' }));
    const dlg = screen.getByRole('dialog');
    await u.click(within(dlg).getByLabelText('Tarif saisonnier'));
    await u.type(within(dlg).getByLabelText(/Détail du tarif/), '-15 % le lundi');
    await u.click(within(dlg).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(state.lieux.find((l) => l.id === 'l-new')).toMatchObject({ tarif_saisonnier: true, detail_tarif: '-15 % le lundi' }));

    const again = (await screen.findByText('Nouveau bar')).closest('article') as HTMLElement;
    await u.click(within(again).getByRole('button', { name: 'Masquer' }));
    await waitFor(() => expect(state.lieux.find((l) => l.id === 'l-new')?.statut).toBe('masque'));
    await u.click(screen.getByRole('button', { name: /^Masqués/ }));
    const hidden = (await screen.findByText('Nouveau bar')).closest('article') as HTMLElement;
    await u.click(within(hidden).getByRole('button', { name: 'Supprimer' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(state.lieux.find((l) => l.id === 'l-new')).toBeUndefined());
  });

  it('modérateur (non admin) : pas d’onglet Lieux', async () => {
    const state = seedDemo(() => NOW);
    const modo = state.profiles.find((p) => p.pseudo === 'modo.enjoy')!;
    modo.role = 'moderator';
    await mountV1({ path: '/admin', as: 'modo.enjoy', flags: ON, state });
    await screen.findByRole('tab', { name: /Signalements/ });
    expect(screen.queryByRole('tab', { name: 'Lieux' })).toBeNull();
  });
});

describe('Lot 2 · confidentialité', () => {
  it('géolocalisation facultative, qui ne quitte pas l’appareil (avec le drapeau seulement)', async () => {
    await mountV1({ path: '/confidentialite', flags: ON });
    expect(await screen.findByRole('heading', { name: 'Ta position (facultatif)' })).toBeInTheDocument();
    expect(screen.getByText(/reste sur ton téléphone/)).toBeInTheDocument();
  });
  it('drapeau éteint : pas de section position', async () => {
    await mountV1({ path: '/confidentialite' });
    await screen.findByRole('heading', { name: 'Confidentialité' });
    expect(screen.queryByText('Ta position (facultatif)')).toBeNull();
  });
});
