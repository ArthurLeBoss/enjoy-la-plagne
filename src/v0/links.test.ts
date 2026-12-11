import { describe, expect, it } from 'vitest';
import { loadLinks, parseLinks, safeUrl } from './links';

describe('liens V0', () => {
  it("n'accepte que des liens https", () => {
    expect(safeUrl('https://chat.whatsapp.com/abc')).toBe('https://chat.whatsapp.com/abc');
    expect(safeUrl('http://exemple.fr')).toBeNull();
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('')).toBeNull();
    expect(safeUrl(42)).toBeNull();
  });
  it('ignore les zones inconnues et les valeurs vides', () => {
    const l = parseLinks({ general: 'https://g.example', zones: { centre: 'https://c.example', inconnue: 'https://x.example', soleil: '' } });
    expect(l.general).toBe('https://g.example/');
    expect(l.zones).toEqual({ centre: 'https://c.example/' });
  });
  it('lit la configuration à chaque visite, sans cache', async () => {
    let init: RequestInit | undefined;
    const fake = (async (_u: string, i?: RequestInit) => {
      init = i;
      return new Response(JSON.stringify({ zones: { '1800': 'https://z.example' } }));
    }) as unknown as typeof fetch;
    const l = await loadLinks(fake);
    expect(init?.cache).toBe('no-cache');
    expect(l.zones['1800']).toBe('https://z.example/');
  });
  it('le fichier livré est valide et couvre toutes les zones', async () => {
    const raw = (await import('../../public/config/links.json')).default;
    expect(Object.keys(raw.zones)).toHaveLength(11);
  });
});
