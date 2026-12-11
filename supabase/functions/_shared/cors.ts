// En-têtes CORS : seule l'origine du site (ALLOWED_ORIGIN) peut appeler les fonctions.
export function corsHeaders(origin: string | null, allowed: string | undefined): Record<string, string> {
  const ok = allowed && origin && allowed.split(',').map((s) => s.trim()).includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? (origin as string) : (allowed?.split(',')[0] ?? ''),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin'
  };
}
