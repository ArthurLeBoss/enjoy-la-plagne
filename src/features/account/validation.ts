import { addDays, localDay } from '../../lib/dates';

export const PSEUDO_RE = /^[A-Za-z0-9._-]{3,20}$/;

export function validPseudo(p: string): boolean {
  return PSEUDO_RE.test(p.trim());
}

export type StayError = 'order' | 'past' | 'tooLong' | null;
export function stayError(from: string, to: string, maxDays = 21, now = new Date()): StayError {
  if (!from || !to) return 'order';
  if (to < from) return 'order';
  if (to < localDay(now)) return 'past';
  const days = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400_000) + 1;
  if (days > maxDays) return 'tooLong';
  return null;
}

/** Valeurs par défaut des dates d'un vacancier : aujourd'hui, + 7 jours. */
export function defaultStay(now = new Date()): { from: string; to: string } {
  const today = localDay(now);
  return { from: today, to: addDays(today, 7) };
}

/** Code saisi → 8 caractères en majuscules, sans espaces ni tirets. */
export function normalizeCode(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

/** Affichage du code par blocs de 4 : « ABCD EFGH ». */
export function formatCode(input: string): string {
  const c = normalizeCode(input).slice(0, 8);
  return c.length > 4 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;
}
