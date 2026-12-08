import { ZONE_IDS } from '../../src/domain/catalog';
import { IDEE_CATEGORIES, LIEU_TYPES, type IdeeCategorie, type IdeeMoment, type LieuType } from '../../src/data/types';
import fr from '../../src/i18n/fr.json';
import { norm, parseCsv, sqlText, type Problem } from './csv';

export const IDEES_COLUMNS = ['titre', 'categorie', 'type_lieu_suggere', 'zone', 'moment', 'description', 'places_suggerees', 'actif'] as const;

export type IdeeImport = {
  line: number; titre: string; categorie: IdeeCategorie; type_lieu_suggere: LieuType | null; zone_id: string | null;
  moment: IdeeMoment; description: string; places_suggerees: number | null; actif: boolean;
};

const CATS = new Map<string, IdeeCategorie>(IDEE_CATEGORIES.map((c) => [norm(c), c] as [string, IdeeCategorie]).concat([['soiree', 'soiree'], ['restaurant', 'resto']]));
const TYPES = new Map<string, LieuType>(LIEU_TYPES.flatMap((t) => [[norm(t), t], [norm(t.replace(/_/g, ' ')), t], [norm(fr.lieux.type[t]), t]] as [string, LieuType][]));
const ZONES = new Map<string, string>(ZONE_IDS.flatMap((z) => [[norm(z), z], [norm((fr.zone as Record<string, string>)[z] ?? z), z]] as [string, string][]));
const MOMENTS = new Map<string, IdeeMoment>([['jour', 'jour'], ['soir', 'soir'], ['indifferent', 'indifferent'], ['', 'indifferent']]);

export function checkIdees(text: string): { ok: IdeeImport[]; errors: Problem[]; warnings: Problem[] } {
  const { header, rows } = parseCsv(text);
  const errors: Problem[] = [], warnings: Problem[] = [], ok: IdeeImport[] = [];
  for (const c of IDEES_COLUMNS) if (!header.includes(c)) errors.push({ line: 1, column: c, message: 'colonne absente de l’en-tête' });
  if (errors.length) return { ok, errors, warnings };
  const seen = new Map<string, number>();
  for (const { line, cells } of rows) {
    const err = (column: string, message: string) => errors.push({ line, column, message });
    const before = errors.length;
    const titre = cells.titre ?? '';
    if (!titre) err('titre', 'obligatoire, vide');
    else if (titre.length < 3 || titre.length > 80) err('titre', `${titre.length} caractères (3 à 80)`);
    const categorie = CATS.get(norm(cells.categorie ?? ''));
    if (!categorie) err('categorie', cells.categorie ? `« ${cells.categorie} » inconnue (${IDEE_CATEGORIES.join(', ')})` : 'obligatoire, vide');
    let type: LieuType | null = null;
    if (cells.type_lieu_suggere) {
      type = TYPES.get(norm(cells.type_lieu_suggere)) ?? null;
      if (!type) err('type_lieu_suggere', `« ${cells.type_lieu_suggere} » inconnu (${LIEU_TYPES.join(', ')}, ou vide)`);
    }
    let zone: string | null = null;
    if (cells.zone) {
      zone = ZONES.get(norm(cells.zone)) ?? null;
      if (!zone) err('zone', `« ${cells.zone} » inconnue (${ZONE_IDS.join(', ')}, ou vide pour toutes)`);
    }
    const moment = MOMENTS.get(norm(cells.moment ?? ''));
    if (!moment) err('moment', `« ${cells.moment} » : écrire jour, soir ou indifferent`);
    const description = cells.description ?? '';
    if (!description) err('description', 'obligatoire, vide');
    else if (description.length > 140) err('description', `${description.length} caractères, 140 au plus`);
    if (/—/.test(titre + description)) err(description.includes('—') ? 'description' : 'titre', 'tiret long interdit dans les textes de l’app');
    let places: number | null = null;
    if (cells.places_suggerees) {
      places = Number(cells.places_suggerees);
      if (!Number.isInteger(places) || places < 2 || places > 30) err('places_suggerees', `« ${cells.places_suggerees} » : nombre entier de 2 à 30, ou vide`);
    }
    const actifTxt = norm(cells.actif ?? '');
    if (!['', 'oui', 'non'].includes(actifTxt)) err('actif', `« ${cells.actif} » : écrire oui ou non`);
    if (titre) {
      const key = `${zone ?? '*'}|${norm(titre)}`;
      if (seen.has(key)) err('titre', `déjà présent ligne ${seen.get(key)} pour la même zone`);
      else seen.set(key, line);
    }
    if (errors.length === before && categorie && moment) {
      ok.push({ line, titre, categorie, type_lieu_suggere: type, zone_id: zone, moment, description, places_suggerees: places, actif: actifTxt !== 'non' });
    }
  }
  return { ok, errors, warnings };
}

/** SQL à exécuter avec la clé serveur. Rejouable : même titre et même zone = mise à jour. */
export function ideesToSql(list: IdeeImport[]): string {
  const values = list.map((i) => `  (${[
    sqlText(i.titre), sqlText(i.categorie), sqlText(i.type_lieu_suggere), sqlText(i.zone_id), sqlText(i.moment), sqlText(i.description),
    i.places_suggerees === null ? 'null' : String(i.places_suggerees), String(i.actif)
  ].join(', ')})`);
  return `-- Généré par scripts/import-idees.ts. À exécuter dans l'éditeur SQL de Supabase.
begin;
insert into public.idees (titre, categorie, type_lieu_suggere, zone_id, moment, description, places_suggerees, actif)
values
${values.join(',\n')}
on conflict (lower(titre), coalesce(zone_id, '*')) do update set
  categorie = excluded.categorie, type_lieu_suggere = excluded.type_lieu_suggere, moment = excluded.moment,
  description = excluded.description, places_suggerees = excluded.places_suggerees, actif = excluded.actif;
commit;
`;
}
