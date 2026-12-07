import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from './fr.json';
import { isEnabled } from '../flags';

export type Lang = 'fr' | 'en';
const KEY = 'enjoy.lang';

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr } },
  lng: 'fr',
  fallbackLng: 'fr',
  // Les textes de design/textes-fr.json utilisent {variable}. On garde ce format.
  interpolation: { prefix: '{', suffix: '}', escapeValue: false },
  returnNull: false,
  react: { useSuspense: false }
});

i18n.on('languageChanged', (lng) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
});

function storedLang(): Lang | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'fr' || v === 'en' ? v : null;
  } catch {
    return null;
  }
}

/** Langue de départ : choix mémorisé, sinon langue du navigateur, sinon français. */
export function detectLang(nav: { languages?: readonly string[]; language?: string } = navigator): Lang {
  const stored = storedLang();
  if (stored) return stored;
  const list = nav.languages?.length ? nav.languages : [nav.language ?? 'fr'];
  for (const l of list) {
    if (l.toLowerCase().startsWith('fr')) return 'fr';
    if (l.toLowerCase().startsWith('en')) return 'en';
  }
  return 'fr';
}

/** V1.5 · J9 : l'anglais n'est chargé que si le drapeau est allumé. */
export async function initLanguage(): Promise<void> {
  if (!isEnabled('v15English')) return;
  const en = (await import('./en.json')).default;
  i18n.addResourceBundle('en', 'translation', en, true, true);
  await i18n.changeLanguage(detectLang());
}

export async function setLanguage(lang: Lang): Promise<void> {
  try { localStorage.setItem(KEY, lang); } catch { /* ignore */ }
  if (lang === 'en' && !i18n.hasResourceBundle('en', 'translation')) {
    i18n.addResourceBundle('en', 'translation', (await import('./en.json')).default, true, true);
  }
  await i18n.changeLanguage(lang);
}

export default i18n;
