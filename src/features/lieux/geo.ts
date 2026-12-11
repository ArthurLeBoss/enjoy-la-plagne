/** Calculs de position, faits uniquement dans le navigateur : la position n'est jamais envoyée ni stockée. */
export type Pos = { lat: number; lng: number };

/** Centre de La Plagne (entre Plagne Centre et Belle Plagne). */
export const STATION: Pos = { lat: 45.5065, lng: 6.6925 };
/** Au-delà, on considère la personne « loin de la station » : on ne recentre pas la carte sur elle. */
export const LOIN_KM = 15;

export function distanceKm(a: Pos, b: Pos): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** « 850 m », « 2,3 km », « 48 km ». */
export function formatDistance(km: number, lang = 'fr'): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  const n = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return `${n.toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR')} km`;
}

/** Cadre de La Plagne : la carte ne sort pas de cette zone, la base refuse un lieu en dehors. */
export const BOUNDS = { minLat: 45.40, maxLat: 45.65, minLng: 6.55, maxLng: 6.85 };
export const inBounds = (p: Pos) => p.lat >= BOUNDS.minLat && p.lat <= BOUNDS.maxLat && p.lng >= BOUNDS.minLng && p.lng <= BOUNDS.maxLng;
