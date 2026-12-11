import type { Idee, IdeeCategorie, Lieu, LieuType } from '../../data/types';
import { distanceKm, type Pos } from '../lieux/geo';

export type Moment = 'aujourdhui' | 'soir' | 'weekend';
export type IdeeFilter = { zone: string | null; categorie: IdeeCategorie | null; moment: Moment | null; tarif: boolean };

/**
 * Catégorie d'activité préremplie depuis une idée. Les idées ont deux catégories de plus
 * (resto, balade) : elles vont dans « Autre », sauf si une catégorie active porte le même identifiant.
 */
export function ideeToCategory(c: IdeeCategorie, active: string[]): string {
  if (active.includes(c)) return c;
  return active.includes('autre') ? 'autre' : (active[0] ?? 'autre');
}

/** Types de lieu à proposer d'abord pour une catégorie d'activité. */
const PREFERRED: Record<string, LieuType[]> = {
  bar: ['bar'], soiree: ['bar', 'restaurant'], resto: ['restaurant'], ski: ['location', 'point_de_vue'],
  sport: ['location', 'autre', 'point_de_vue'], balade: ['point_de_vue'], autre: []
};
/** Catégorie d'activité suggérée pour un type de lieu (« Organiser une activité ici »). */
export const TYPE_TO_CATEGORY: Record<LieuType, string> = {
  bar: 'bar', restaurant: 'autre', magasin: 'autre', location: 'ski', service: 'autre', point_de_vue: 'sport', autre: 'autre'
};

/** Tri commun : tarif saisonnier d'abord, puis distance si la position est connue, puis nom. */
export function sortLieux(list: Lieu[], me: Pos | null): Lieu[] {
  const d = (l: Lieu) => (me ? distanceKm(me, { lat: l.latitude, lng: l.longitude }) : 0);
  return [...list].sort((a, b) => Number(b.tarif_saisonnier) - Number(a.tarif_saisonnier) || d(a) - d(b) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Lieux publiés de la zone, du type suggéré par l'idée (tous, avant la coupe à 3). */
export function lieuxForIdee(i: Idee, lieux: Lieu[], zone: string | null, me: Pos | null): Lieu[] {
  if (!i.type_lieu_suggere) return [];
  return sortLieux(lieux.filter((l) => l.statut === 'publie' && l.type === i.type_lieu_suggere && (!zone || l.zone_id === zone)), me);
}

export function filterIdees(idees: Idee[], f: IdeeFilter, lieux: Lieu[]): Idee[] {
  return idees.filter((i) =>
    (!f.zone || !i.zone_id || i.zone_id === f.zone) &&
    (!f.categorie || i.categorie === f.categorie) &&
    (!f.moment || f.moment === 'weekend' || i.moment === 'indifferent' || (f.moment === 'aujourdhui' ? i.moment === 'jour' : i.moment === 'soir')) &&
    (!f.tarif || lieuxForIdee(i, lieux, f.zone, null).some((l) => l.tarif_saisonnier)));
}

/** Idées propres à la zone d'abord, puis celles valables partout. */
export function sortIdees(list: Idee[], zone: string | null): Idee[] {
  return [...list].sort((a, b) => Number(!!zone && b.zone_id === zone) - Number(!!zone && a.zone_id === zone) || a.titre.localeCompare(b.titre, 'fr'));
}

/** Choix du lieu dans le formulaire : lieux de la zone, types adaptés à la catégorie d'abord. */
export function lieuxForForm(lieux: Lieu[], zone: string, category: string | null, q: string, tarifOnly: boolean): { zone: Lieu[]; other: Lieu[] } {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const query = norm(q.trim());
  const pref = PREFERRED[category ?? ''] ?? [];
  const keep = (l: Lieu) => l.statut === 'publie' && (!tarifOnly || l.tarif_saisonnier) && (!query || norm(l.nom).includes(query));
  const rank = (l: Lieu) => (pref.includes(l.type) ? 0 : 1);
  const sorted = (list: Lieu[]) => sortLieux(list, null).sort((a, b) => rank(a) - rank(b));
  return {
    zone: sorted(lieux.filter((l) => l.zone_id === zone && keep(l))),
    // Les autres zones ne s'affichent que pendant une recherche.
    other: query ? sorted(lieux.filter((l) => l.zone_id !== zone && keep(l))) : []
  };
}
