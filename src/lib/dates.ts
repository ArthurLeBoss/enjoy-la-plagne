/** Dates en heure de La Plagne (Europe/Paris), quel que soit le fuseau du téléphone. */
export const TZ = 'Europe/Paris';

const partsFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function parts(d: Date) {
  const o: Record<string, string> = {};
  for (const p of partsFmt.formatToParts(d)) o[p.type] = p.value;
  return { y: Number(o.year), m: Number(o.month), d: Number(o.day), h: Number(o.hour), min: Number(o.minute) };
}

/** AAAA-MM-JJ du jour local d'une date. */
export function localDay(d: Date | string): string {
  const p = parts(typeof d === 'string' ? new Date(d) : d);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** Instant UTC correspondant à AAAA-MM-JJ HH:MM à Paris. */
export function zonedToUtc(day: string, time: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const p = parts(guess);
  const asLocal = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}

/** « 19h00 », « 8h30 » (format des maquettes). */
export function formatTime(d: Date | string): string {
  const p = parts(typeof d === 'string' ? new Date(d) : d);
  return `${p.h}h${String(p.min).padStart(2, '0')}`;
}

/** « HH:MM » pour un champ <input type=time>. */
export function inputTime(d: Date | string): string {
  const p = parts(typeof d === 'string' ? new Date(d) : d);
  return `${String(p.h).padStart(2, '0')}:${String(p.min).padStart(2, '0')}`;
}

const dayFmt = (lang: string) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
const shortFmt = (lang: string) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', { timeZone: TZ, day: 'numeric', month: 'short' });

/** « lun. 7 déc. » */
export function formatDay(d: Date | string, lang = 'fr'): string {
  return dayFmt(lang).format(typeof d === 'string' ? new Date(d) : d);
}

/** « 14 déc. » pour une date AAAA-MM-JJ. */
export function formatShortDate(day: string, lang = 'fr'): string {
  return shortFmt(lang).format(new Date(`${day}T12:00:00Z`));
}

export type RelDay = 'today' | 'tomorrow' | 'yesterday' | null;
export function relativeDay(d: Date | string, now = new Date()): RelDay {
  const day = localDay(d);
  const today = localDay(now);
  if (day === today) return 'today';
  if (day === addDays(today, 1)) return 'tomorrow';
  if (day === addDays(today, -1)) return 'yesterday';
  return null;
}

/** Intervalle [début, fin[ en UTC pour un filtre de date. */
export function dateRange(filter: string | null | undefined, now = new Date()): { from: Date; to: Date | null } {
  const today = localDay(now);
  if (!filter || filter === 'week') return { from: now, to: zonedToUtc(addDays(today, 7), '00:00') };
  if (filter === 'today') return { from: now, to: zonedToUtc(addDays(today, 1), '00:00') };
  if (filter === 'tomorrow') return { from: zonedToUtc(addDays(today, 1), '00:00'), to: zonedToUtc(addDays(today, 2), '00:00') };
  if (filter === 'all') return { from: now, to: null };
  return { from: zonedToUtc(filter, '00:00'), to: zonedToUtc(addDays(filter, 1), '00:00') };
}

/** « 12 min », « 3 h », « 2 j » (format court des maquettes). */
export function ago(d: Date | string, now = new Date()): { unit: 'min' | 'h' | 'd'; n: number } {
  const s = Math.max(0, (now.getTime() - new Date(d).getTime()) / 1000);
  if (s < 3600) return { unit: 'min', n: Math.max(1, Math.round(s / 60)) };
  if (s < 86400) return { unit: 'h', n: Math.round(s / 3600) };
  return { unit: 'd', n: Math.round(s / 86400) };
}
