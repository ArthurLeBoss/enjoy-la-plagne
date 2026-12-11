// Règle : les espacements (padding, margin, gap, positions) passent par l'échelle des tokens (--space-*).
// Échoue s'il reste une valeur en pixels (hors 0) dans le CSS ou dans un style en ligne des composants.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const errors = [];
const PROPS = /(?<![\w-])(padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|gap|row-gap|column-gap|inset|top|right|bottom|left)\s*:\s*([^;{}]+)/g;

for (const f of ['src/styles/components.css', 'src/styles/base.css']) {
  const css = readFileSync(join(root, f), 'utf8');
  for (const m of css.matchAll(PROPS)) {
    const value = m[2].replace(/(?:var|env)\([^)]*\)/g, '');
    if (/(?<![\d.])[1-9]\d*px/.test(value)) errors.push(`${f}: ${m[1]}: ${m[2].trim()}`);
  }
}
const walk = (d) => readdirSync(d).flatMap((x) => (statSync(join(d, x)).isDirectory() ? walk(join(d, x)) : [join(d, x)]));
for (const f of walk(join(root, 'src')).filter((x) => x.endsWith('.tsx'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\b(gap|padding\w*|margin\w*|rowGap|columnGap)\s*:\s*('[^']*'|\d+)/g)) {
    const v = m[2];
    if (/^\d+$/.test(v) ? Number(v) !== 0 : /(?<![\d.])[1-9]\d*px/.test(v.replace(/(?:var|env)\([^)]*\)/g, ''))) {
      if (f.endsWith('QrPage.tsx') && m[1] === 'margin') continue; // option de la bibliothèque QR, pas du CSS
      errors.push(`${f.replace(root, '')}: ${m[1]}: ${v}`);
    }
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} espacement(s) hors de l'échelle des tokens.`);
  process.exit(1);
}
console.log('Espacements OK : tout passe par les tokens.');
