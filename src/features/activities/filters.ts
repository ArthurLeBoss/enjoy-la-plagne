import { CATEGORIES, LEVELS, isZoneId, type Category, type Level, type ZoneId } from '../../domain/catalog';
import type { ActivityFilter } from '../../data/types';

/** Filtres de la liste dans l'URL : ?zone=…&date=…&niveau=…&cat=… */
export function readFilter(sp: URLSearchParams): Required<ActivityFilter> {
  const zone = sp.get('zone');
  const cat = sp.get('cat');
  const lvl = sp.get('niveau');
  const date = sp.get('date');
  return {
    zone: isZoneId(zone) ? zone : null,
    category: (CATEGORIES as readonly string[]).includes(cat ?? '') ? (cat as Category) : null,
    level: (LEVELS as readonly string[]).includes(lvl ?? '') && lvl !== 'all' ? (lvl as Level) : null,
    date: date && (/^(today|tomorrow|week)$/.test(date) || /^\d{4}-\d{2}-\d{2}$/.test(date)) ? date : 'week'
  };
}

export function writeFilter(f: Required<ActivityFilter>): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.zone) sp.set('zone', f.zone);
  if (f.category) sp.set('cat', f.category);
  if (f.level) sp.set('niveau', f.level);
  if (f.date && f.date !== 'week') sp.set('date', f.date);
  return sp;
}

export function activeCount(f: Required<ActivityFilter>): number {
  return [f.zone, f.category, f.level, f.date !== 'week' ? f.date : null].filter(Boolean).length;
}

/** Zone choisie sur ce téléphone (« Ma zone »). Préférence locale, sans compte. */
const KEY = 'enjoy.zone';
export function storedZone(): ZoneId | null {
  try {
    const v = localStorage.getItem(KEY);
    return isZoneId(v) ? v : null;
  } catch {
    return null;
  }
}
export function storeZone(z: ZoneId | null): void {
  try {
    if (z) localStorage.setItem(KEY, z);
    else localStorage.removeItem(KEY);
  } catch {
    /* stockage indisponible : on ignore */
  }
}
