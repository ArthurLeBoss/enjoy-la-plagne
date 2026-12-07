import { describe, expect, it } from 'vitest';
import { withDb, rejects } from './helpers';
import { asRole, countAs, matrix, seedWorld, tryAs } from './fixtures';

const ADD = `insert into public.categories (id, name_fr, name_en, icon, sort) values ('yoga', 'Yoga', 'Yoga', 'heart', 5)`;

describe('J10 · catégories', () => {
  it('seuls les admins ajoutent une catégorie', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, vacancierExpire: false, moderateur: false, banni: false, admin: true },
        (r) => tryAs(db, w, r, () => db.query(ADD)));
      expect(errs).toEqual([]);
    });
  });

  it('une catégorie ajoutée sert tout de suite, sans code ; les anciennes activités gardent la leur', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'admin', () => db.query(ADD));
      expect(await countAs(db, w, 'visiteur', `select id from public.categories where id = 'yoga'`)).toBe(1);
      await asRole(db, w, 'membre', () => db.query(`select public.create_activity('Yoga au lever', 'yoga', 'centre', 'Salle hors-sac', now() + interval '1 day')`));
      expect((await db.query(`select category from public.activities where id = $1`, [w.activity])).rows[0].category).toBe('ski');
    });
  });

  it('désactiver : plus de nouvelles activités, les anciennes restent', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'admin', () => db.query(`update public.categories set active = false where id = 'ski'`));
      expect(await rejects(db, () => asRole(db, w, 'membre', () => db.query(`select public.create_activity('Ski', 'ski', 'centre', 'Front', now() + interval '1 day')`)))).toBe('category_inactive');
      expect(await countAs(db, w, 'visiteur', `select id from public.activities where id = $1`, [w.activity])).toBe(1);
      expect(await countAs(db, w, 'visiteur', `select id from public.categories where id = 'ski'`)).toBe(0);
    });
  });

  it("l'identifiant d'une catégorie intégrée ne change pas ; une catégorie inconnue est refusée", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await tryAs(db, w, 'admin', () => db.query(`update public.categories set id = 'skii' where id = 'ski'`))).toBe(false);
      expect(await tryAs(db, w, 'admin', () => db.query(`update public.categories set name_fr = 'Glisse' where id = 'ski'`))).toBe(true);
      expect(await rejects(db, () => asRole(db, w, 'membre', () => db.query(`select public.create_activity('X', 'inconnue', 'centre', 'Y', now() + interval '1 day')`)))).toMatch(/category/);
    });
  });
});
