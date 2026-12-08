import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkIdees } from '../../scripts/import/idees';
import { formatProblems } from '../../scripts/import/csv';

const HEAD = 'titre,categorie,type_lieu_suggere,zone,moment,description,places_suggerees,actif';

describe('Lot 2 · import idees.csv', () => {
  it('le fichier de départ : une vingtaine d’idées, sur plusieurs zones et toutes les catégories', () => {
    const r = checkIdees(readFileSync('idees.csv', 'utf8'));
    expect(r.errors).toEqual([]);
    expect(r.ok.length).toBeGreaterThanOrEqual(18);
    expect(new Set(r.ok.map((i) => i.categorie))).toEqual(new Set(['ski', 'sport', 'bar', 'soiree', 'resto', 'balade', 'autre']));
    expect(new Set(r.ok.map((i) => i.zone_id)).size).toBeGreaterThanOrEqual(5);
    expect(r.ok.some((i) => i.zone_id === null)).toBe(true);
  });

  it('rapport lisible : ligne, colonne, problème', () => {
    const csv = [HEAD,
      'Apéro,bar,bar,,soir,Un verre.,8,oui',
      'Yo,poker,piscine,lune,matin,,1,peut-être',
      `Long,bar,,centre,soir,${'x'.repeat(141)},,`,
      'Apéro,bar,,,soir,Doublon.,,'
    ].join('\n');
    const r = checkIdees(csv);
    expect(r.ok.map((i) => i.titre)).toEqual(['Apéro']);
    const txt = formatProblems('Erreur :', r.errors);
    for (const part of [
      'ligne 3, colonne titre : 2 caractères (3 à 80)', 'ligne 3, colonne categorie : « poker » inconnue', 'ligne 3, colonne type_lieu_suggere : « piscine » inconnu',
      'ligne 3, colonne zone : « lune » inconnue', 'ligne 3, colonne moment : « matin »', 'ligne 3, colonne description : obligatoire, vide',
      'ligne 3, colonne places_suggerees', 'ligne 3, colonne actif', 'ligne 4, colonne description : 141 caractères, 140 au plus',
      'ligne 5, colonne titre : déjà présent ligne 2 pour la même zone'
    ]) expect(txt).toContain(part);
  });
});
