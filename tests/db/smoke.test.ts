import { describe, expect, it } from 'vitest';
import { withDb } from './helpers';

describe('base de test', () => {
  it('démarre avec la couche Supabase simulée', async () => {
    await withDb(async (db) => {
      const r = await db.query("select count(*)::int as n from pg_roles where rolname in ('anon','authenticated','service_role')");
      expect(r.rows[0].n).toBe(3);
    });
  });
});
