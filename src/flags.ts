/**
 * Drapeaux de fonctionnalité.
 * V1.5 et V2 sont désactivés par défaut. Les allumer en production est une décision humaine :
 * il faut poser la variable VITE_FLAG_xxx=true dans Vercel, jamais dans le code.
 */
export type Flag =
  | 'v1' // app complète (sinon : page aiguilleur V0 seule)
  | 'v15English' // J9 interface en anglais
  | 'v15Categories' // J10 catégories gérées par un admin
  | 'v2Availability' // J11 calendrier de dispos
  | 'v2Suggestions' // J12 suggestions
  | 'v2Passkeys' // J13 passkeys
  | 'bonsPlans' // Lot 2 · onglet Bons plans (carte des lieux)
  | 'idees'; // Lot 2 · idées d'activités

const ENV_KEYS: Record<Flag, string> = {
  v1: 'VITE_FLAG_V1',
  v15English: 'VITE_FLAG_V15_ENGLISH',
  v15Categories: 'VITE_FLAG_V15_CATEGORIES',
  v2Availability: 'VITE_FLAG_V2_AVAILABILITY',
  v2Suggestions: 'VITE_FLAG_V2_SUGGESTIONS',
  v2Passkeys: 'VITE_FLAG_V2_PASSKEYS',
  bonsPlans: 'VITE_FLAG_BONS_PLANS',
  idees: 'VITE_FLAG_IDEES'
};

const DEFAULTS: Record<Flag, boolean> = {
  v1: false,
  v15English: false,
  v15Categories: false,
  v2Availability: false,
  v2Suggestions: false,
  v2Passkeys: false,
  bonsPlans: false,
  idees: false
};

let overrides: Partial<Record<Flag, boolean>> = {};

export function isEnabled(flag: Flag, env: Record<string, string | boolean | undefined> = import.meta.env): boolean {
  if (flag in overrides) return overrides[flag] === true;
  const raw = env[ENV_KEYS[flag]];
  if (raw === undefined || raw === '') return DEFAULTS[flag];
  return raw === true || raw === 'true' || raw === '1';
}

/** Tests uniquement. */
export function setFlagOverrides(next: Partial<Record<Flag, boolean>>): void {
  overrides = next;
}
