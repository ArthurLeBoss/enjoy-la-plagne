/**
 * Import des idées d'activités : `npm run import:idees -- idees.csv`
 * Vérifie chaque ligne (rapport : ligne, colonne, problème), puis écrit supabase/seed/idees.sql
 * à coller dans l'éditeur SQL de Supabase. Pour retirer une idée : actif = non, puis réimporter.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { checkIdees, ideesToSql } from './import/idees';
import { formatProblems } from './import/csv';

const [file = 'idees.csv', out = 'supabase/seed/idees.sql'] = process.argv.slice(2).filter((a) => a !== '--');
const { ok, errors, warnings } = checkIdees(readFileSync(file, 'utf8'));
if (warnings.length) console.warn(formatProblems('Attention :', warnings));
if (errors.length) {
  console.error(formatProblems('Erreur :', errors));
  console.error(`\n${errors.length} erreur(s) dans ${file}. Rien n'a été écrit. Corrige et relance.`);
  process.exit(1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, ideesToSql(ok));
console.log(`${ok.length} idée(s) prêtes. Fichier écrit : ${out}`);
