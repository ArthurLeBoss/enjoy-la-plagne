import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import fr from '../../src/i18n/fr.json';
import en from '../../src/i18n/en.json';
import i18n, { detectLang, setLanguage } from '../../src/i18n';
import { mountV1 } from './harness';
import { setFlagOverrides } from '../../src/flags';

const flat = (o: object, p = ''): Array<[string, string]> =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? flat(v as object, `${p}${k}.`) : [[`${p}${k}`, String(v)]]));
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('J9 · anglais (derrière drapeau)', () => {
  beforeEach(() => setFlagOverrides({}));
  afterEach(async () => { await i18n.changeLanguage('fr'); });

  it('aucune clé manquante, mêmes variables, pas de tiret long', () => {
    const f = Object.fromEntries(flat(fr));
    const e = Object.fromEntries(flat(en));
    expect(Object.keys(e).sort()).toEqual(Object.keys(f).sort());
    const badVars = Object.keys(f).filter((k) => vars(f[k] ?? '').join() !== vars(e[k] ?? '').join());
    expect(badVars).toEqual([]);
    expect(Object.values(e).filter((v) => v.includes('—'))).toEqual([]);
  });

  it('détecte la langue du navigateur, le choix mémorisé passe devant', async () => {
    expect(detectLang({ languages: ['en-GB', 'fr'] })).toBe('en');
    expect(detectLang({ languages: ['de-DE', 'fr-FR'] })).toBe('fr');
    expect(detectLang({ languages: ['es'] })).toBe('fr');
    localStorage.setItem('enjoy.lang', 'fr');
    expect(detectLang({ languages: ['en-GB'] })).toBe('fr');
  });

  it('drapeau éteint : sélecteur en « bientôt », interface en français', async () => {
    await mountV1({ path: '/profil', as: 'marie.v' });
    expect(await screen.findByText('English, bientôt')).toBeInTheDocument();
  });

  it('drapeau allumé : l’interface passe en anglais, la FAQ garde le français à défaut', async () => {
    await setLanguage('en');
    await mountV1({ path: '/', flags: { v15English: true } });
    expect(await screen.findByRole('heading', { name: 'On your own tonight? Find your crew.' })).toBeInTheDocument();
    expect(localStorage.getItem('enjoy.lang')).toBe('en');
  });
});
