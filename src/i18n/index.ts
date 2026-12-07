import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from './fr.json';

export const SUPPORTED_LANGS = ['fr'] as const;
export type Lang = 'fr' | 'en';

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr } },
  lng: 'fr',
  fallbackLng: 'fr',
  // Les textes de design/textes-fr.json utilisent {variable}. On garde ce format.
  interpolation: { prefix: '{', suffix: '}', escapeValue: false },
  returnNull: false,
  react: { useSuspense: false }
});

/** Ajoute une langue à chaud (V1.5, derrière drapeau). */
export function addLanguage(lang: Lang, resources: Record<string, unknown>): void {
  i18n.addResourceBundle(lang, 'translation', resources, true, true);
}

export default i18n;
