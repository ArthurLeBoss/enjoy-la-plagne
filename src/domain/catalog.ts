import type { IconName } from '../ui/icon-paths';

/** Zones de la station, dans l'ordre d'affichage. Les zones « à confirmer » viennent du brief. */
export const ZONES = [
  { id: 'aime2000', toConfirm: false },
  { id: 'centre', toConfirm: false },
  { id: '1800', toConfirm: false },
  { id: 'village', toConfirm: false },
  { id: 'soleil', toConfirm: false },
  { id: 'bellecote', toConfirm: false },
  { id: 'belleplagne', toConfirm: false },
  { id: 'montchavin', toConfirm: true },
  { id: 'coches', toConfirm: true },
  { id: 'montalbert', toConfirm: true },
  { id: 'champagny', toConfirm: true }
] as const;

export type ZoneId = (typeof ZONES)[number]['id'];
export const ZONE_IDS = ZONES.map((z) => z.id) as ZoneId[];

export function isZoneId(v: unknown): v is ZoneId {
  return typeof v === 'string' && (ZONE_IDS as string[]).includes(v);
}

/** Catégories d'activités V1 (liste fixe, J10 la rend administrable derrière drapeau). */
export const CATEGORIES = ['ski', 'sport', 'bar', 'soiree', 'autre'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_ICON: Record<Category | 'custom', IconName> = {
  ski: 'ski', sport: 'sport', bar: 'bar', soiree: 'soiree', autre: 'dots', custom: 'tag'
};
export const CATEGORY_KEY: Record<Category, string> = {
  ski: 'category.ski', sport: 'category.sport', bar: 'category.bar', soiree: 'category.party', autre: 'category.other'
};

export const QCATEGORIES = ['housing', 'transport', 'work', 'health', 'daily', 'deals'] as const;
export type QCategory = (typeof QCATEGORIES)[number];
export const QCATEGORY_ICON: Record<QCategory, IconName> = {
  housing: 'home', transport: 'bus', work: 'briefcase', health: 'heart', daily: 'bag', deals: 'tag'
};

export const LEVELS = ['all', 'intermediate', 'confirmed'] as const;
export type Level = (typeof LEVELS)[number];

export const REPORT_REASONS = ['spam', 'offensive', 'danger', 'private', 'other'] as const;
/** Motifs de « Signaler une erreur » sur un lieu. */
export const LIEU_REPORT_REASONS = ['wrong_info', 'closed', 'spam', 'offensive', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number] | (typeof LIEU_REPORT_REASONS)[number];
