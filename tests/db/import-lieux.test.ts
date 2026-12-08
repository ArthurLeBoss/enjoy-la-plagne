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
