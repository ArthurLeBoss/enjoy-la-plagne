import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { withDb } from './helpers';
import { checkLieux, lieuxToSql } from '../../scripts/import/lieux';

describe('Lot 2 · SQL généré par l’import des lieux', () => {
  it('s’applique avec la clé serveur, publie, garde le tarif, et se rejoue sans doublon', async () => {
    const sql = lieuxToSql(checkLieux(readFileSync('lieux.csv', 'utf8')).ok).replace(/^(begin|commit);$/gm, '');
    await withDb(async (db) => {
      await db.query(sql);
      await db.query(sql);
      const r = await db.query(`select count(*)::int as n, count(*) filter (where statut = 'publie')::int as pub, count(*) filter (where tarif_saisonnier)::int as tarif from public.lieux where nom like '%(exemple fictif)'`);
      expect(r.rows[0]).toEqual({ n: 5, pub: 5, tarif: 2 });
    });
  });
});

describe('Lot 2 · SQL généré par l’import des idées', () => {
  it('s’applique, se rejoue sans doublon, et une idée passée à « non » n’est plus renvoyée', async () => {
    const { checkIdees, ideesToSql } = await import('../../scripts/import/idees');
    const strip = (s: string) => s.replace(/^(begin|commit);$/gm, '');
    const list = checkIdees(readFileSync('idees.csv', 'utf8')).ok;
    await withDb(async (db) => {
      await db.query(strip(ideesToSql(list)));
      await db.query(strip(ideesToSql(list)));
      expect((await db.query('select count(*)::int as n from public.idees')).rows[0].n).toBe(list.length);
      const off = list.map((i, k) => (k === 0 ? { ...i, actif: false } : i));
      await db.query(strip(ideesToSql(off)));
      await db.query('set local role anon');
      expect((await db.query('select count(*)::int as n from public.idees')).rows[0].n).toBe(list.length - 1);
      await db.query('reset role');
    });
  });
});
