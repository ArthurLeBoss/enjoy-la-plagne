import { describe, expect, it } from 'vitest';
import { withDb, as } from './helpers';
import { seedWorld, tryAs } from './fixtures';

describe('export de secours', () => {
  it('exporte les contenus publics sans aucune donnée de compte, côté serveur seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await tryAs(db, w, 'admin', () => db.query('select public.backup_export()'))).toBe(false);
      const out = (await as(db, { role: 'service_role' }, () => db.query('select public.backup_export() as e'))).rows[0].e;
      expect(out.zones).toHaveLength(11);
      expect(out.questions).toHaveLength(1);
      expect(out.answers).toHaveLength(1);
      const text = JSON.stringify(out);
      for (const pseudo of ['sam.cuisine', 'lea_snow', 'marco.bp']) expect(text).not.toContain(pseudo);
      expect(text).not.toMatch(/author_id|user_id|stay_to|code_hash/);
    });
  });
});
