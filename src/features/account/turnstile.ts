/**
 * Captcha invisible Cloudflare Turnstile. Le jeton est vérifié côté serveur par Supabase Auth
 * (réglage « Enable Captcha protection » du projet). Sans clé de site, renvoie null (dev, démo).
 */
type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string) => void;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

function load(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
      s.onerror = () => reject(new Error('turnstile'));
      document.head.appendChild(s);
    });
  }
  return loading;
}

export async function getCaptchaToken(siteKey: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined): Promise<string | null> {
  if (!siteKey) return null;
  const ts = await load();
  const host = document.createElement('div');
  host.style.display = 'none';
  document.body.appendChild(host);
  try {
    return await new Promise<string>((resolve, reject) => {
      const id = ts.render(host, {
        sitekey: siteKey,
        size: 'invisible',
        appearance: 'interaction-only',
        execution: 'execute',
        callback: (token: string) => resolve(token),
        'error-callback': () => reject(new Error('captcha')),
        'timeout-callback': () => reject(new Error('captcha'))
      });
      ts.execute(id);
    });
  } finally {
    host.remove();
  }
}
