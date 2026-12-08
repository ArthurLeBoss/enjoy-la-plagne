/**
 * Horaires d'un lieu : pour chaque jour (lundi = 0 … dimanche = 6), fermé (liste vide) ou une à trois plages.
 * Une plage dont la fin est avant ou égale au début passe minuit (18:00 → 02:00 : ouvert jusqu'à 2 h le lendemain).
 * Tout le calcul se fait en heure de La Plagne (Europe/Paris), changements d'heure compris.
 * Pas d'import : ce module sert aussi au script d'import (node --experimental-strip-types).
 */
export type Plage = [string, string];
/** 7 jours, lundi d'abord. `null` = horaires inconnus. */
export type Horaires = Plage[][];

export const JOURS_CSV = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const toMin = (h: string): number => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
/** « 08:00 » → « 8:00 » (format d'affichage demandé). */
export const fmtHeure = (h: string): string => `${Number(h.slice(0, 2))}:${h.slice(3, 5)}`;

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const WD: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Jour de la semaine (lundi = 0) et minute du jour à La Plagne. */
export function localNow(d: Date): { jour: number; min: number } {
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(d)) p[x.type] = x.value;
  return { jour: WD[p.weekday ?? 'Mon'] ?? 0, min: Number(p.hour) * 60 + Number(p.minute) };
}

export function valider(h: unknown): h is Horaires {
  if (!Array.isArray(h) || h.length !== 7) return false;
  return h.every((jour) => Array.isArray(jour) && jour.length <= 3 && jour.every((p) => Array.isArray(p) && p.length === 2 && HHMM.test(p[0]) && HHMM.test(p[1]) && p[0] !== p[1]));
}

export type Statut =
  | { etat: 'inconnu' }
  | { etat: 'ouvert'; fermeA: string; fermeDemain: boolean }
  | { etat: 'ferme'; prochain: { quand: 'aujourdhui' | 'demain' | 'jour'; jour: number; heure: string } | null };

/** Ouvert ou fermé maintenant, avec l'heure de fermeture ou de prochaine ouverture. */
export function statut(h: Horaires | null | undefined, now: Date): Statut {
  if (!h || !valider(h)) return { etat: 'inconnu' };
  const { jour, min } = localNow(now);
  // 1. Plages d'aujourd'hui
  for (const [a, b] of h[jour] ?? []) {
    const s = toMin(a), e = toMin(b);
    if (e > s ? min >= s && min < e : min >= s) return { etat: 'ouvert', fermeA: b, fermeDemain: e <= s };
  }
  // 2. Plages d'hier qui passent minuit
  const hier = (jour + 6) % 7;
  for (const [a, b] of h[hier] ?? []) {
    const s = toMin(a), e = toMin(b);
    if (e <= s && min < e) return { etat: 'ouvert', fermeA: b, fermeDemain: false };
  }
  // 3. Prochaine ouverture : plus tard aujourd'hui, puis les 7 jours suivants
  const auj = (h[jour] ?? []).map(([a]) => a).filter((a) => toMin(a) > min).sort();
  if (auj[0]) return { etat: 'ferme', prochain: { quand: 'aujourdhui', jour, heure: auj[0] } };
  for (let i = 1; i <= 7; i++) {
    const j = (jour + i) % 7;
    const debuts = (h[j] ?? []).map(([a]) => a).sort();
    if (debuts[0]) return { etat: 'ferme', prochain: { quand: i === 1 ? 'demain' : 'jour', jour: j, heure: debuts[0] } };
  }
  return { etat: 'ferme', prochain: null };
}

/** Ouvert à un instant donné (avertissement « lieu fermé à cette heure » du formulaire d'activité). */
export const ouvertA = (h: Horaires | null | undefined, d: Date): boolean | null => {
  const s = statut(h, d);
  return s.etat === 'inconnu' ? null : s.etat === 'ouvert';
};

// ---------------------------------------------------------------------------
// Format texte du CSV : « lun-ven 08:00-18:00; sam 09:00-19:00; dim ferme »
// plusieurs plages séparées par une virgule : « 12:00-14:30,19:00-23:00 »
// ---------------------------------------------------------------------------
export type ParseResult = { ok: true; horaires: Horaires } | { ok: false; erreur: string };

export function parseHoraires(txt: string): ParseResult {
  const h: (Plage[] | null)[] = [null, null, null, null, null, null, null];
  const morceaux = txt.split(';').map((x) => x.trim()).filter(Boolean);
  if (!morceaux.length) return { ok: false, erreur: 'horaires vides' };
  for (const m of morceaux) {
    const sp = m.search(/\s/);
    if (sp < 0) return { ok: false, erreur: `« ${m} » : il manque les heures ou « ferme »` };
    const joursTxt = m.slice(0, sp).toLowerCase();
    const reste = m.slice(sp).trim().toLowerCase();
    const jours: number[] = [];
    for (const part of joursTxt.split(',')) {
      const [d1, d2] = part.split('-');
      const i1 = JOURS_CSV.indexOf(d1 as never), i2 = d2 === undefined ? i1 : JOURS_CSV.indexOf(d2 as never);
      if (i1 < 0 || i2 < 0) return { ok: false, erreur: `jour inconnu « ${part} » (lun, mar, mer, jeu, ven, sam, dim)` };
      for (let i = i1; ; i = (i + 1) % 7) { jours.push(i); if (i === i2) break; }
    }
    let plages: Plage[] = [];
    if (!['ferme', 'fermé'].includes(reste)) {
      for (const p of reste.split(',').map((x) => x.trim())) {
        const mm = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(p);
        if (!mm) return { ok: false, erreur: `plage « ${p} » illisible (format 08:00-18:00)` };
        const a = `${mm[1]?.padStart(2, '0')}:${mm[2]}`, b = `${mm[3]?.padStart(2, '0')}:${mm[4]}`;
        if (!HHMM.test(a) || !HHMM.test(b)) return { ok: false, erreur: `heure impossible dans « ${p} »` };
        if (a === b) return { ok: false, erreur: `plage « ${p} » vide (début = fin)` };
        plages.push([a, b]);
      }
      if (plages.length > 3) return { ok: false, erreur: `${plages.length} plages pour « ${joursTxt} » (3 au plus)` };
      plages = plages.sort((x, y) => toMin(x[0]) - toMin(y[0]));
    }
    for (const j of jours) {
      if (h[j] !== null) return { ok: false, erreur: `${JOURS_CSV[j]} est donné deux fois` };
      h[j] = plages;
    }
  }
  const manquants = h.map((x, i) => (x === null ? JOURS_CSV[i] : null)).filter(Boolean);
  if (manquants.length) return { ok: false, erreur: `jours sans horaires : ${manquants.join(', ')} (écrire « ferme » s'il est fermé)` };
  return { ok: true, horaires: h as Horaires };
}

export function formatHoraires(h: Horaires): string {
  return h.map((plages, i) => `${JOURS_CSV[i]} ${plages.length ? plages.map(([a, b]) => `${a}-${b}`).join(',') : 'ferme'}`).join('; ');
}
