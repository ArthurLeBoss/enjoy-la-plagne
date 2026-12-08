/**
 * Lecture CSV simple et sûre : guillemets doubles, séparateur virgule ou point-virgule
 * (détecté sur la ligne d'en-tête, pour les exports Excel français), retours à la ligne dans un champ.
 */
export type CsvTable = { header: string[]; rows: { line: number; cells: Record<string, string> }[]; sep: ',' | ';' };

export function parseCsv(text: string): CsvTable {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const firstLine = src.slice(0, src.indexOf('\n') >= 0 ? src.indexOf('\n') : undefined);
  const sep: ',' | ';' = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const records: { line: number; fields: string[] }[] = [];
  let field = '', fields: string[] = [], quoted = false, line = 1, start = 1;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else { if (c === '\n') line++; field += c; }
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) { fields.push(field); field = ''; }
    else if (c === '\n') { fields.push(field); records.push({ line: start, fields }); fields = []; field = ''; line++; start = line; }
    else field += c;
  }
  if (field !== '' || fields.length) { fields.push(field); records.push({ line: start, fields }); }
  const nonEmpty = records.filter((r) => r.fields.some((f) => f.trim() !== ''));
  const header = (nonEmpty.shift()?.fields ?? []).map((h) => h.trim().toLowerCase());
  return {
    sep,
    header,
    rows: nonEmpty.map((r) => ({ line: r.line, cells: Object.fromEntries(header.map((h, i) => [h, (r.fields[i] ?? '').trim()])) }))
  };
}

/** Échappement d'une chaîne pour SQL (littéral entre apostrophes). */
export const sqlText = (v: string | null) => (v === null ? 'null' : `'${v.replace(/'/g, "''")}'`);

/** Compare sans tenir compte des majuscules, accents ni espaces superflus. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export type Problem = { line: number; column: string; message: string };
export const formatProblems = (title: string, list: Problem[]) =>
  list.map((p) => `${title} ligne ${p.line}, colonne ${p.column} : ${p.message}`).join('\n');
