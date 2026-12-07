import { describe, expect, it } from 'vitest';
import { withDb, as } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs } from './fixtures';

const TUE = `public.local_today() + 1`;

async function free(db: import('./helpers').Db, uid: string, opts: { visible: boolean; level?: string }) {
  await db.query(`update public.profiles set level = $2 where id = $1`, [uid, opts.level ?? 'intermediate']);
  await as(db, { role: 'authenticated', uid }, async () => {
    await db.query(`insert into public.availability (user_id, day) values ($1, ${TUE})`, [uid]);
    await db.query('select public.set_availability_visible($1)', [opts.visible]);
  });
}

describe('J11 · dispos', () => {
  it('privé par défaut : personne ne lit les dispos des autres dans la table', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await free(db, w.ids.inscrit as string, { visible: true });
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, vacancier: false, moderateur: false, admin: false, banni: false, inscrit: true },
        async (r) => (await countAs(db, w, r, 'select * from public.availability where user_id = $1', [w.ids.inscrit])) === 1);
      expect(errs).toEqual([]);
    });
  });

  it("une personne sans opt-in n'est jamais visible, même avec des dispos", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await free(db, w.ids.inscrit as string, { visible: false });
      await free(db, w.ids.organisateur as string, { visible: true });
      for (const r of ['membre', 'moderateur', 'admin'] as const) {
        const rows = await asRole(db, w, r, async () => (await db.query(`select pseudo from public.free_on(${TUE})`)).rows.map((x) => x.pseudo));
        expect(rows, r).toEqual(['marco.bp']);
      }
      expect(await countAs(db, w, 'visiteur', `select * from public.free_on(${TUE})`)).toBe(0);
    });
  });

  it('retirer son consentement cache tout de suite', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await free(db, w.ids.organisateur as string, { visible: true });
      await asRole(db, w, 'organisateur', () => db.query('select public.set_availability_visible(false)'));
      expect(await countAs(db, w, 'membre', `select * from public.free_on(${TUE})`)).toBe(0);
      const pref = (await db.query('select visible, consented_at from public.availability_prefs where user_id = $1', [w.ids.organisateur])).rows[0];
      expect(pref).toEqual({ visible: false, consented_at: null });
    });
  });

  it('dispos dans les 4 semaines à venir, pour soi seulement ; pas pour un banni ou un séjour fini', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await tryAs(db, w, 'membre', () => db.query(`insert into public.availability (user_id, day) values ($1, public.local_today() + 40)`, [w.ids.membre]))).toBe(false);
      expect(await tryAs(db, w, 'membre', () => db.query(`insert into public.availability (user_id, day) values ($1, ${TUE})`, [w.ids.inscrit]))).toBe(false);
      for (const r of ['banni', 'vacancierExpire'] as const) {
        expect(await tryAs(db, w, r, () => db.query(`insert into public.availability (user_id, day) values ($1, ${TUE})`, [w.ids[r]])), r).toBe(false);
      }
      expect(await tryAs(db, w, 'vacancier', () => db.query(`insert into public.availability (user_id, day) values ($1, ${TUE})`, [w.ids.vacancier]))).toBe(true);
    });
  });

  it('la purge de fin de saison efface les dispos et retire les consentements', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await free(db, w.ids.organisateur as string, { visible: true });
      await as(db, { role: 'service_role' }, () => db.query(`select public.season_purge(now() - interval '30 days')`));
      expect(Number((await db.query('select count(*) from public.availability')).rows[0].count)).toBe(0);
      expect((await db.query('select visible from public.availability_prefs')).rows.every((r) => r.visible === false)).toBe(true);
    });
  });
});

describe('J12 · suggestions', () => {
  it('compte exact des personnes visibles de mon niveau, sans identité, sans les invisibles', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const me = w.ids.membre as string;
      await db.query(`update public.profiles set level = 'intermediate' where id = $1`, [me]);
      const a = await createUser(db, { pseudo: 'libre_a' });
      const b = await createUser(db, { pseudo: 'libre_b' });
      const c = await createUser(db, { pseudo: 'libre_c' });
      const hidden = await createUser(db, { pseudo: 'cache' });
      const expert = await createUser(db, { pseudo: 'expert' });
      await free(db, a, { visible: true });
      await free(db, b, { visible: true });
      await free(db, c, { visible: true, level: 'all' });
      await free(db, hidden, { visible: false });
      await free(db, expert, { visible: true, level: 'confirmed' });
      const r = await as(db, { role: 'authenticated', uid: me }, () => db.query('select * from public.availability_suggestions()'));
      expect(r.rows).toHaveLength(1);
      expect(r.rows[0].n).toBe(3);
      expect(Object.keys(r.rows[0]).sort()).toEqual(['day', 'n']);
    });
  });

  it('pas de suggestion pour une seule personne (on ne devine personne)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const a = await createUser(db, { pseudo: 'seul' });
      await free(db, a, { visible: true });
      const r = await asRole(db, w, 'membre', () => db.query('select * from public.availability_suggestions()'));
      expect(r.rowCount).toBe(0);
    });
  });
});
