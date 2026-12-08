import type { Api } from './api';

/**
 * Choix de la source de données :
 * - VITE_DATA_SOURCE=fake : données d'exemple en mémoire (démo, e2e). Ne jamais poser en production : un bandeau « Démo » le signale.
 * - sinon Supabase, si l'URL et la clé publique sont fournies.
 * - sinon null : l'app affiche « App pas encore branchée ».
 */
export async function resolveApi(env: Record<string, string | boolean | undefined> = import.meta.env): Promise<Api | null> {
  if (env.VITE_DATA_SOURCE === 'fake') {
    const [{ createFakeApi }, { seedDemo }] = await Promise.all([import('./fakeApi'), import('./demoSeed')]);
    const state = seedDemo();
    // Démo seulement : ?demo_as=pseudo ouvre la démo au nom d'un compte d'exemple (captures, essais).
    const as = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('demo_as') : null;
    if (as) state.me = state.profiles.find((p) => p.pseudo === as)?.id ?? null;
    return createFakeApi(state);
  }
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (typeof url === 'string' && url && typeof key === 'string' && key) {
    const { createSupabaseApi } = await import('./supabaseApi');
    return createSupabaseApi(url, key);
  }
  return null;
}
