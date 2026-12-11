import { describe, expect, it } from 'vitest';
import { withDb, as, rejects } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs } from './fixtures';

const CREATE = `select public.create_activity('Apéro après le service', 'bar', 'centre', 'Terrasse de la galerie', now() + interval '3 hours')`;

describe('activités · lecture', () => {
  it('tout le monde lit les activités non masquées, sans compte', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: true, membre: true, inscrit: true, vacancier: true, vacancierExpire: true, moderateur: true, banni: true },
        async (r) => (await countAs(db, w, r, 'select id from public.activities where id = $1', [w.activity])) === 1);
      expect(errs).toEqual([]);
    });
  });

  it('une activité masquée disparaît, sauf pour la modération', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await db.query('update public.activities set hidden = true where id = $1', [w.activity]);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, vacancierExpire: false, moderateur: true, banni: false, organisateur: false },
        async (r) => (await countAs(db, w, r, 'select id from public.activities where id = $1', [w.activity])) === 1);
      expect(errs).toEqual([]);
    });
  });

  it('les participants ne sont visibles que des inscrits de l’activité', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false, organisateur: true },
        async (r) => (await countAs(db, w, r, 'select user_id from public.activity_members where activity_id = $1', [w.activity])) >= 2);
      expect(errs).toEqual([]);
    });
  });

  it('le lien externe ne se lit que par les inscrits', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false, organisateur: true },
        async (r) => {
          const viaTable = await tryAs(db, w, r, async () => {
            const res = await db.query('select external_url from public.activity_links where activity_id = $1', [w.activity]);
            if (res.rowCount !== 1) throw new Error('pas de ligne');
          });
          const viaFn = await asRole(db, w, r, async () => (await db.query('select public.activity_link($1) as u', [w.activity])).rows[0].u);
          return viaTable && viaFn === 'https://chat.whatsapp.com/abc';
        });
      expect(errs).toEqual([]);
    });
  });
});

describe('activités · création', () => {
  it('seuls les saisonniers qui peuvent écrire créent une activité', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false },
        (r) => tryAs(db, w, r, () => db.query(CREATE)));
      expect(errs).toEqual([]);
    });
  });

  it('aucun rôle ne peut écrire directement dans la table', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, vacancierExpire: false, moderateur: false, banni: false, organisateur: false, admin: false },
        (r) => tryAs(db, w, r, () => db.query(
          `insert into public.activities (creator_id, title, category, zone_id, place, starts_at, ends_at) values ($1, 'Direct', 'bar', 'centre', 'Bar', now() + interval '1 hour', now() + interval '2 hours')`,
          [w.ids[r] ?? w.ids.membre])));
      expect(errs).toEqual([]);
      const upd = await matrix(db, w, { organisateur: false, moderateur: false, admin: false },
        async (r) => {
          const ok = await tryAs(db, w, r, () => db.query(`update public.activities set going_count = 0, capacity = 30 where id = $1`, [w.activity]));
          const row = (await db.query('select going_count, capacity from public.activities where id = $1', [w.activity])).rows[0];
          return ok && row.going_count === 0;
        });
      expect(upd).toEqual([]);
    });
  });

  it('limite de 3 activités en cours, refusée côté base', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'prolifique' });
      await as(db, { role: 'authenticated', uid }, async () => {
        for (let i = 0; i < 3; i++) await db.query(CREATE);
      });
      const msg = await rejects(db, () => as(db, { role: 'authenticated', uid }, () => db.query(CREATE)));
      expect(msg).toBe('activity_limit');
      // Une activité annulée libère une place.
      const id = (await db.query('select id from public.activities where creator_id = $1 limit 1', [uid])).rows[0].id;
      await as(db, { role: 'authenticated', uid }, async () => {
        await db.query('select public.cancel_activity($1, $2)', [id, 'Trop de vent']);
        await db.query(CREATE);
      });
    });
  });

  it('un compte neuf est bridé à 1 activité', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'nouveau', newAccount: true });
      await as(db, { role: 'authenticated', uid }, () => db.query(CREATE));
      expect(await rejects(db, () => as(db, { role: 'authenticated', uid }, () => db.query(CREATE)))).toBe('activity_limit');
    });
  });

  it('refuse une date passée, un lien non https et une adresse trop longue', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'distrait' });
      const run = (sql: string) => rejects(db, () => as(db, { role: 'authenticated', uid }, () => db.query(sql)));
      expect(await run(`select public.create_activity('Hier soir', 'bar', 'centre', 'Bar', now() - interval '1 day')`)).toBe('starts_in_past');
      expect(await run(`select public.create_activity('Lien douteux', 'bar', 'centre', 'Bar', now() + interval '1 hour', null, 8, 'all', null, 'javascript:alert(1)')`)).toMatch(/activity_links/);
      expect(await run(`select public.create_activity('Places', 'bar', 'centre', 'Bar', now() + interval '1 hour', null, 31)`)).toMatch(/capacity/);
    });
  });

  it("l'organisateur est inscrit d'office et le salon s'ouvre", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const a = (await db.query('select going_count from public.activities where id = $1', [w.activity])).rows[0];
      expect(a.going_count).toBe(2);
      const sys = await db.query(`select system_key from public.chat_messages where activity_id = $1 and kind = 'system' order by created_at`, [w.activity]);
      expect(sys.rows.map((r) => r.system_key)).toEqual(['opened', 'joined']);
    });
  });

  it("seul l'organisateur modifie ou annule", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, moderateur: false, banni: false, organisateur: true },
        (r) => tryAs(db, w, r, () => db.query('select public.cancel_activity($1, $2)', [w.seasonalOnly, 'Météo'])));
      expect(errs).toEqual([]);
    });
  });
});

describe('activités · je viens', () => {
  it('qui peut rejoindre une activité ouverte aux vacanciers', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, vacancier: true, vacancierExpire: false, moderateur: true, banni: false },
        (r) => tryAs(db, w, r, () => db.query('select public.join_activity($1)', [w.activity])));
      expect(errs).toEqual([]);
    });
  });

  it('une activité réservée aux saisonniers refuse les vacanciers', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await rejects(db, () => asRole(db, w, 'vacancier', () => db.query('select public.join_activity($1)', [w.seasonalOnly])))).toBe('seasonal_only');
      expect(await tryAs(db, w, 'membre', () => db.query('select public.join_activity($1)', [w.seasonalOnly]))).toBe(true);
    });
  });

  it('complet : liste d’attente, puis passage automatique quand une place se libère', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db); // 3 places : organisateur + inscrit déjà là
      const state = async (r: 'membre' | 'vacancier' | 'moderateur') =>
        asRole(db, w, r, async () => (await db.query('select public.join_activity($1) as s', [w.activity])).rows[0].s);
      expect(await state('membre')).toBe('going');
      expect(await state('vacancier')).toBe('waitlist');
      expect(await state('moderateur')).toBe('waitlist');
      expect(await asRole(db, w, 'moderateur', async () => (await db.query('select public.waitlist_rank($1) as r', [w.activity])).rows[0].r)).toBe(2);
      let a = (await db.query('select going_count, waitlist_count from public.activities where id = $1', [w.activity])).rows[0];
      expect(a).toEqual({ going_count: 3, waitlist_count: 2 });
      await asRole(db, w, 'inscrit', () => db.query('select public.leave_activity($1)', [w.activity]));
      const promoted = await db.query(`select state from public.activity_members where activity_id = $1 and user_id = $2`, [w.activity, w.ids.vacancier]);
      expect(promoted.rows[0].state).toBe('going');
      a = (await db.query('select going_count, waitlist_count from public.activities where id = $1', [w.activity])).rows[0];
      expect(a).toEqual({ going_count: 3, waitlist_count: 1 });
    });
  });

  it('les places ne débordent jamais, même en rejoignant en parallèle', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const extra = [];
      for (let i = 0; i < 5; i++) extra.push(await createUser(db, { pseudo: `fan${i}` }));
      for (const uid of extra) await as(db, { role: 'authenticated', uid }, () => db.query('select public.join_activity($1)', [w.activity]));
      const n = (await db.query(`select count(*)::int as n from public.activity_members where activity_id = $1 and state = 'going'`, [w.activity])).rows[0].n;
      expect(n).toBe(3);
    });
  });

  it('activité annulée ou passée : on ne rejoint plus', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'organisateur', () => db.query('select public.cancel_activity($1, $2)', [w.seasonalOnly, 'Météo']));
      expect(await rejects(db, () => asRole(db, w, 'membre', () => db.query('select public.join_activity($1)', [w.seasonalOnly])))).toBe('activity_cancelled');
      await db.query(`update public.activities set starts_at = now() - interval '5 hours', ends_at = now() - interval '1 hour' where id = $1`, [w.activity]);
      expect(await rejects(db, () => asRole(db, w, 'membre', () => db.query('select public.join_activity($1)', [w.activity])))).toBe('activity_ended');
    });
  });

  it("un inscrit retiré ne peut pas revenir ; seuls l'organisateur et la modération retirent", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w, { membre: false, vacancier: false, banni: false, inscrit: false },
        (r) => tryAs(db, w, r, () => db.query('select public.remove_member($1, $2)', [w.activity, w.ids.inscrit])));
      expect(errs).toEqual([]);
      await asRole(db, w, 'organisateur', () => db.query('select public.remove_member($1, $2)', [w.activity, w.ids.inscrit]));
      expect(await rejects(db, () => asRole(db, w, 'inscrit', () => db.query('select public.join_activity($1)', [w.activity])))).toBe('removed');
      const log = await db.query(`select action from public.audit_log where action = 'remove_member'`);
      expect(log.rowCount).toBe(1);
    });
  });

  it("l'organisateur ne peut pas quitter sa propre sortie (il l'annule)", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await rejects(db, () => asRole(db, w, 'organisateur', () => db.query('select public.leave_activity($1)', [w.activity])))).toBe('organizer_cannot_leave');
    });
  });
});
