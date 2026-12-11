import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { mountV1 } from './harness';
import { setFlagOverrides } from '../../src/flags';
import fr from '../../src/i18n/fr.json';

beforeEach(() => setFlagOverrides({}));

describe('Lot 2 · mentions légales et confidentialité', () => {
  it('mentions légales : toutes les rubriques, champs inconnus entre crochets', async () => {
    await mountV1({ path: '/mentions-legales' });
    for (const h of ['Éditeur', 'Directeur de la publication', 'Contact', 'Hébergeur', 'Base de données', 'Propriété intellectuelle', 'Responsabilité', 'Données personnelles', 'Tes droits']) {
      expect(await screen.findByRole('heading', { name: h })).toBeInTheDocument();
    }
    const main = screen.getByRole('main');
    for (const p of ["[NOM DE L'ÉDITEUR]", '[ADRESSE]', '[EMAIL DE CONTACT]', '[SIRET]', '[DIRECTEUR DE LA PUBLICATION]']) expect(main).toHaveTextContent(p);
    expect(main).toHaveTextContent('Vercel');
    expect(main).toHaveTextContent('Supabase');
    expect(main).toHaveTextContent("Union européenne");
  });

  it('chaque champ entre crochets est listé dans A_COMPLETER.md', () => {
    const todo = readFileSync('A_COMPLETER.md', 'utf8');
    const all = JSON.stringify(fr.legal);
    const fields = new Set(all.match(/\[[A-ZÉÈ' :,]+[^\]]*\]/g) ?? []);
    expect(fields.size).toBeGreaterThanOrEqual(8);
    for (const f of fields) expect(todo, f).toContain(f);
  });

  it('confidentialité : cohérente avec le code (stockage technique, services, purge, suppression)', async () => {
    await mountV1({ path: '/confidentialite' });
    const main = await screen.findByRole('main');
    await screen.findByRole('heading', { name: 'Sur ton téléphone' });
    expect(main).toHaveTextContent('Aucun cookie de suivi');
    expect(main).toHaveTextContent('Turnstile');
    expect(main).toHaveTextContent('plus de 30 jours');
    expect(main).toHaveTextContent('Ni email, ni numéro de téléphone, ni âge, ni employeur');
    expect(within(main).getAllByRole('link', { name: 'Mentions légales' })[0]).toHaveAttribute('href', '/mentions-legales');
  });

  it('création de compte : liens vers les mentions légales et la confidentialité', async () => {
    await mountV1({ path: '/compte/nouveau' });
    const p = (await screen.findByText(/Pour en savoir plus/)).closest('p') as HTMLElement;
    expect(within(p).getByRole('link', { name: 'Mentions légales' })).toHaveAttribute('href', '/mentions-legales');
    expect(within(p).getByRole('link', { name: 'Confidentialité' })).toHaveAttribute('href', '/confidentialite');
  });

  it('le code stocke bien ce que dit la page : aucun cookie posé, session en stockage local', () => {
    const src = readFileSync('src/data/supabaseApi.ts', 'utf8');
    expect(src).toContain("storageKey: 'enjoy-auth'");
    const all = ['src/features/activities/filters.ts', 'src/i18n/index.ts', 'src/features/home/HomePage.tsx'].map((f) => readFileSync(f, 'utf8')).join('');
    expect(all).not.toContain('document.cookie');
  });
});
