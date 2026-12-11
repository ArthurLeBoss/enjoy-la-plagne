// Contrôles des textes :
// 1. toute clé t('...') utilisée dans src existe dans fr.json (avec ses formes plurielles) ;
// 2. aucun texte d'interface écrit en dur dans le JSX ;
// 3. aucun tiret cadratin dans les textes ;
// 4. (V1.5) si en.json existe, il a exactement les mêmes clés que fr.json.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const root = new URL('..', import.meta.url).pathname;
const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]));
const fr = Object.fromEntries(flatten(JSON.parse(readFileSync(join(root, 'src/i18n/fr.json'), 'utf8'))));
const has = (k) => k in fr || `${k}_one` in fr || `${k}_other` in fr;

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?)$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p);
  }
};
walk(join(root, 'src'));

const errors = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*['"`]([a-zA-Z0-9_.]+)['"`]/g)) {
    if (!has(m[1])) errors.push(`${f}: clé absente ${m[1]}`);
  }
  if (f.endsWith('.tsx')) {
    // Analyse JSX réelle (compilateur TypeScript) : texte entre balises et attributs visibles.
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (n) => {
      if (ts.isJsxText(n)) {
        const txt = n.getText().trim();
        if (/[A-Za-zÀ-ÿ]/.test(txt)) errors.push(`${f}: texte en dur « ${txt} »`);
      }
      if (ts.isJsxAttribute(n) && ['aria-label', 'title', 'placeholder', 'alt', 'label'].includes(n.name.getText()) && n.initializer && ts.isStringLiteral(n.initializer)) {
        if (/[A-Za-zÀ-ÿ]/.test(n.initializer.text)) errors.push(`${f}: attribut en dur ${n.name.getText()}="${n.initializer.text}"`);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
}
for (const [k, v] of Object.entries(fr)) if (typeof v === 'string' && v.includes('—')) errors.push(`fr.json: tiret cadratin dans ${k}`);

const enPath = join(root, 'src/i18n/en.json');
if (existsSync(enPath)) {
  const en = Object.fromEntries(flatten(JSON.parse(readFileSync(enPath, 'utf8'))));
  for (const k of Object.keys(fr)) if (!(k in en)) errors.push(`en.json: clé manquante ${k}`);
  for (const k of Object.keys(en)) if (!(k in fr)) errors.push(`en.json: clé en trop ${k}`);
  for (const [k, v] of Object.entries(en)) if (typeof v === 'string' && v.includes('—')) errors.push(`en.json: tiret cadratin dans ${k}`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problème(s) de textes.`);
  process.exit(1);
}
console.log(`Textes OK : ${files.length} fichiers, ${Object.keys(fr).length} clés.`);
