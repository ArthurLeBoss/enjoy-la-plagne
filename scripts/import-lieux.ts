/**
 * Import des lieux depuis un CSV : `npm run import:lieux -- lieux.csv`
 * 1. vérifie chaque ligne et affiche un rapport lisible (ligne, colonne, problème) ;
 * 2. si tout est bon, écrit supabase/seed/lieux.sql, à coller dans l'éditeur SQL de Supabase.
 * Aucune donnée n'est envoyée nulle part par ce script.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { checkLieux, lieuxToSql } from './import/lieux';
import { formatProblems } from './import/csv';

const [file = 'lieux.csv', out = 'supabase/seed/lieux.sql'] = process.argv.slice(2).filter((a) => a !== '--');
const { ok, errors, warnings } = checkLieux(readFileSync(file, 'utf8'));
if (warnings.length) console.warn(formatProblems('Attention :', warnings));
if (errors.length) {
  console.error(formatProblems('Erreur :', errors));
  console.error(`\n${errors.length} erreur(s) dans ${file}. Rien n'a été écrit. Corrige et relance.`);
  process.exit(1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, lieuxToSql(ok));
console.log(`${ok.length} lieu(x) prêts. Fichier écrit : ${out}`);
