import { ZONE_IDS } from '../../src/domain/catalog';
import { LIEU_TYPES, type LieuType } from '../../src/data/types';
import { parseHoraires, type Horaires } from '../../src/lib/horaires';
import fr from '../../src/i18n/fr.json';
import { norm, parseCsv, sqlText, type Problem } from './csv';

export const LIEUX_COLUMNS = ['nom', 'type', 'zone', 'latitude', 'longitude', 'description', 'lien', 'acces', 'horaires', 'horaires_note', 'tarif_saisonnier', 'detail_tarif'] as const;
const REQUIRED = ['nom', 'type', 'zone', 'latitude', 'longitude'] as const;

export type LieuImport = {
  line: number; nom: string; type: LieuType; zone_id: string; latitude: number; longitude: number; description: string | null; lien: string | null;
  acces: string | null; horaires: Horaires | null; horaires_note: string | null; tarif_saisonnier: boolean; detail_tarif: string | null;
};

// Types : code ou libellé français (« Location de matériel », « Point de vue »…).
const TYPE_ALIASES = new Map<string, LieuType>(LIEU_TYPES.flatMap((t) => [[norm(t), t], [norm(t.replace(/_/g, ' ')), t], [norm(fr.lieux.type[t]), t]] as [string, LieuType][]));
// Zones : identifiant ou nom affiché (« Plagne Centre », « 1800 »…).
const ZONE_ALIASES = new Map<string, string>(ZONE_IDS.flatMap((z) => [[norm(z), z], [norm((fr.zone as Record<string, string>)[z] ?? z), z]] as [string, string][]));

const num = (s: string) => Number(s.replace(',', '.'));

export function checkLieux(text: string): { ok: LieuImport[]; errors: Problem[]; warnings: Problem[] } {
  const { header, rows } = parseCsv(text);
  const errors: Problem[] = [], warnings: Problem[] = [], ok: LieuImport[] = [];
  for (const c of LIEUX_COLUMNS) if (!header.includes(c)) errors.push({ line: 1, column: c, message: 'colonne absente de l’en-tête' });
  for (const h of header) if (!(LIEUX_COLUMNS as readonly string[]).includes(h)) warnings.push({ line: 1, column: h, message: 'colonne inconnue, ignorée' });
  if (errors.length) return { ok, errors, warnings };

  const seen = new Map<string, number>();
  for (const { line, cells } of rows) {
    const err = (column: string, message: string) => errors.push({ line, column, message });
    const before = errors.length;
    for (const c of REQUIRED) if (!cells[c]) err(c, 'obligatoire, vide');
    const opt = (c: string, max: number) => {
      const v = cells[c] ?? '';
      if (v.length > max) err(c, `${v.length} caractères, ${max} au plus`);
      return v || null;
    };
    const nom = cells.nom ?? '';
    if (nom && (nom.length < 2 || nom.length > 60)) err('nom', `${nom.length} caractères (2 à 60)`);
    const type = TYPE_ALIASES.get(norm(cells.type ?? ''));
    if (cells.type && !type) err('type', `« ${cells.type} » inconnu (bar, restaurant, magasin, location, service, point_de_vue, autre)`);
    const zone = ZONE_ALIASES.get(norm(cells.zone ?? ''));
    if (cells.zone && !zone) err('zone', `« ${cells.zone} » inconnue (${ZONE_IDS.join(', ')})`);
    const lat = num(cells.latitude ?? ''), lng = num(cells.longitude ?? '');
    if (cells.latitude && (!Number.isFinite(lat) || lat < 45.4 || lat > 45.65)) err('latitude', `« ${cells.latitude} » hors de La Plagne (45,40 à 45,65)`);
    if (cells.longitude && (!Number.isFinite(lng) || lng < 6.55 || lng > 6.85)) err('longitude', `« ${cells.longitude} » hors de La Plagne (6,55 à 6,85)`);
    const description = opt('description', 200);
    const lien = opt('lien', 300);
    if (lien && !/^https:\/\/\S+$/.test(lien)) err('lien', 'doit commencer par https:// (sans espace)');
    const acces = opt('acces', 120);
    let horaires: Horaires | null = null;
    if (cells.horaires) {
      const r = parseHoraires(cells.horaires);
      if (r.ok) horaires = r.horaires;
      else err('horaires', r.erreur);
    }
    const horaires_note = opt('horaires_note', 120);
    const tarifTxt = norm(cells.tarif_saisonnier ?? '');
    if (!['', 'oui', 'non'].includes(tarifTxt)) err('tarif_saisonnier', `« ${cells.tarif_saisonnier} » : écrire oui ou non`);
    const tarif = tarifTxt === 'oui';
    const detail_tarif = opt('detail_tarif', 80);
    if (detail_tarif && !tarif) warnings.push({ line, column: 'detail_tarif', message: 'rempli alors que tarif_saisonnier vaut non : il ne s’affichera pas' });
    if (zone && nom) {
      const key = `${zone}|${norm(nom)}`;
      if (seen.has(key)) err('nom', `déjà présent ligne ${seen.get(key)} dans la même zone`);
      else seen.set(key, line);
    }
    if (errors.length === before && type && zone) {
      ok.push({ line, nom, type, zone_id: zone, latitude: lat, longitude: lng, description, lien, acces, horaires, horaires_note, tarif_saisonnier: tarif, detail_tarif });
    }
  }
  return { ok, errors, warnings };
}

/**
 * SQL à exécuter avec la clé serveur (éditeur SQL de Supabase) : lieux publiés, mis à jour s'ils existent déjà
 * (même nom dans la même zone). Rejouable sans doublon.
 */
export function lieuxToSql(list: LieuImport[]): string {
  const values = list.map((l) => `  (${[
    sqlText(l.nom), sqlText(l.type), sqlText(l.zone_id), l.latitude.toFixed(6), l.longitude.toFixed(6), sqlText(l.description), sqlText(l.lien), sqlText(l.acces),
    l.horaires ? `${sqlText(JSON.stringify(l.horaires))}::jsonb` : 'null', sqlText(l.horaires_note), String(l.tarif_saisonnier), sqlText(l.detail_tarif), "'publie'"
  ].join(', ')})`);
  return `-- Généré par scripts/import-lieux.ts. À exécuter dans l'éditeur SQL de Supabase.
begin;
insert into public.lieux (nom, type, zone_id, latitude, longitude, description, lien, acces, horaires, horaires_note, tarif_saisonnier, detail_tarif, statut)
values
${values.join(',\n')}
on conflict (zone_id, lower(nom)) do update set
  type = excluded.type, latitude = excluded.latitude, longitude = excluded.longitude, description = excluded.description,
  lien = excluded.lien, acces = excluded.acces, horaires = excluded.horaires, horaires_note = excluded.horaires_note,
  tarif_saisonnier = excluded.tarif_saisonnier, detail_tarif = excluded.detail_tarif, statut = 'publie';
commit;
`;
}
