import { isZoneId, type ZoneId } from '../domain/catalog';

export type ZoneLinks = { general: string | null; zones: Partial<Record<ZoneId, string>> };

/** Seuls les liens https sont acceptés : un lien mal saisi dans la config ne doit jamais exécuter de code. */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseLinks(raw: unknown): ZoneLinks {
  const out: ZoneLinks = { general: null, zones: {} };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as { general?: unknown; zones?: unknown };
  out.general = safeUrl(r.general);
  if (r.zones && typeof r.zones === 'object') {
    for (const [k, v] of Object.entries(r.zones as Record<string, unknown>)) {
      const url = safeUrl(v);
      if (isZoneId(k) && url) out.zones[k] = url;
    }
  }
  return out;
}

/** Les liens sont lus à l'exécution dans /config/links.json : les changer ne demande ni code ni build. */
export async function loadLinks(fetcher: typeof fetch = fetch): Promise<ZoneLinks> {
  const res = await fetcher('/config/links.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`links ${res.status}`);
  return parseLinks(await res.json());
}
