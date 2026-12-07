import type { IconName } from '../ui/icon-paths';

/** Zones de la station. Les positions du schéma viennent de design/build/lib.js (ZN, ZL). */
export const ZONES = [
  { id: 'montalbert', l1: null, l2: 'Montalbert', x: 64, y: 38, toConfirm: true },
  { id: 'aime2000', l1: null, l2: 'Aime 2000', x: 178, y: 88, toConfirm: false },
  { id: 'montchavin', l1: null, l2: 'Montchavin', x: 286, y: 38, toConfirm: true },
  { id: 'coches', l1: null, l2: 'Les Coches', x: 290, y: 126, toConfirm: true },
  { id: '1800', l1: 'Plagne', l2: '1800', x: 60, y: 172, toConfirm: false },
  { id: 'centre', l1: 'Plagne', l2: 'Centre', x: 178, y: 196, toConfirm: false },
  { id: 'village', l1: 'Plagne', l2: 'Village', x: 292, y: 214, toConfirm: false },
  { id: 'soleil', l1: 'Plagne', l2: 'Soleil', x: 286, y: 296, toConfirm: false },
  { id: 'belleplagne', l1: null, l2: 'Belle Plagne', x: 94, y: 296, toConfirm: false },
  { id: 'bellecote', l1: 'Plagne', l2: 'Bellecôte', x: 202, y: 362, toConfirm: false },
  { id: 'champagny', l1: null, l2: 'Champagny', x: 80, y: 404, toConfirm: true }
] as const;

export type ZoneId = (typeof ZONES)[number]['id'];
export const ZONE_IDS = ZONES.map((z) => z.id) as ZoneId[];

export const ZONE_LINKS: ReadonlyArray<readonly [ZoneId, ZoneId]> = [
  ['montalbert', '1800'], ['montalbert', 'aime2000'], ['aime2000', 'centre'], ['1800', 'centre'],
  ['centre', 'village'], ['village', 'soleil'], ['centre', 'belleplagne'], ['belleplagne', 'bellecote'],
  ['bellecote', 'soleil'], ['coches', 'montchavin'], ['coches', 'village'], ['belleplagne', 'champagny']
];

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
export type ReportReason = (typeof REPORT_REASONS)[number];
