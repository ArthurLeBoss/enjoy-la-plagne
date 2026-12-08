import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkLieux, lieuxToSql } from '../../scripts/import/lieux';
import { formatProblems, parseCsv } from '../../scripts/import/csv';

const HEAD = 'nom,type,zone,latitude,longitude,description,lien,acces,horaires,horaires_note,tarif_saisonnier,detail_tarif';

describe('Lot 2 · import lieux.csv', () => {
  it('le fichier de départ (5 lignes fictives, marquées comme telles) passe sans erreur', () => {
    const r = checkLieux(readFileSync('lieux.csv', 'utf8'));
    expect(r.errors).toEqual([]);
    expect(r.ok).toHaveLength(5);
    expect(r.ok.every((l) => l.nom.includes('(exemple fictif)'))).toBe(true);
    expect(r.ok.find((l) => l.type === 'location')?.zone_id).toBe('belleplagne'); // libellés acceptés
    expect(r.ok.find((l) => l.type === 'restaurant')?.horaires?.[6]).toEqual([]); // « dim ferme »
  });

  it('rapport lisible : ligne, colonne, problème', () => {
    const csv = [HEAD,
      'Bar Correct,bar,centre,45.5,6.68,,,,lun-dim 10:00-20:00,,oui,-10 %',
      'X,cafe,lune,46.9,6.68,,http://site.fr,,lun-ven 08:00-18:00,,peut-être,',
      'Bar Correct,bar,centre,45.5,6.68,,,,"lun-ven 08:00-18:00; sam 09:00-19:00",,non,',
      ',bar,centre,,6.7,,,,lun-dim 25:00-26:00,,non,'
    ].join('\n');
    const r = checkLieux(csv);
    expect(r.ok.map((l) => l.nom)).toEqual(['Bar Correct']);
    const txt = formatProblems('Erreur :', r.errors);
    expect(txt).toContain('Erreur : ligne 3, colonne nom : 1 caractères (2 à 60)');
    expect(txt).toContain('ligne 3, colonne type : « cafe » inconnu');
    expect(txt).toContain('ligne 3, colonne zone : « lune » inconnue');
    expect(txt).toContain('ligne 3, colonne latitude : « 46.9 » hors de La Plagne');
    expect(txt).toContain('ligne 3, colonne lien : doit commencer par https://');
    expect(txt).toContain('ligne 3, colonne tarif_saisonnier : « peut-être » : écrire oui ou non');
    expect(txt).toContain('ligne 4, colonne horaires : jours sans horaires : dim');
    expect(txt).toContain('ligne 4, colonne nom : déjà présent ligne 2 dans la même zone');
    expect(txt).toContain('ligne 5, colonne nom : obligatoire, vide');
    expect(txt).toContain('ligne 5, colonne latitude : obligatoire, vide');
    expect(txt).toContain('ligne 5, colonne horaires : heure impossible');
  });

  it('colonnes manquantes ; avertissement si un détail de tarif est donné sans tarif', () => {
    expect(checkLieux('nom,type\nA,bar').errors.map((e) => e.column)).toContain('latitude');
    const w = checkLieux(`${HEAD}\nBar,bar,centre,45.5,6.68,,,,,,non,-10 %`).warnings;
    expect(w[0]).toMatchObject({ line: 2, column: 'detail_tarif' });
  });

  it('CSV Excel français : point-virgule, guillemets, virgule décimale', () => {
    const csv = `${HEAD.replace(/,/g, ';')}\n"Le ""Refuge""";bar;centre;45,5;6,68;;;;"lun-dim 10:00-12:00,14:00-20:00";;oui;`;
    expect(parseCsv(csv).sep).toBe(';');
    const r = checkLieux(csv);
    expect(r.errors).toEqual([]);
    expect(r.ok[0]).toMatchObject({ nom: 'Le "Refuge"', latitude: 45.5, tarif_saisonnier: true });
    expect(lieuxToSql(r.ok)).toContain("'Le \"Refuge\"'");
  });
});
