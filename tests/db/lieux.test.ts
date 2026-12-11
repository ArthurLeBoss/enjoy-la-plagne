import { describe, expect, it } from 'vitest';
import { withDb, as, rejects, type Db } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs, type World } from './fixtures';

const H = JSON.stringify([[['08:00', '18:00']], [['08:00', '18:00']], [['08:00', '18:00']], [['08:00', '18:00']], [['18:00', '02:00']], [['09:00', '19:00']], []]);

async function lieu(db: Db, statut: 'propose' | 'publie' | 'masque', extra: Record<string, unknown> = {}) {
  // Créé en superutilisateur (comme l'import par le serveur).
  const r = await db.query(
    `insert into public.lieux (nom, type, zone_id, latitude, longitude, statut, tarif_saisonnier, detail_tarif, horaires, propose_par)
     values ($1, 'bar', 'centre', 45.507, 6.677, $2, $3, $4, $5::jsonb, $6) returning id`,
    [extra.nom ?? `Lieu ${statut}`, statut, extra.tarif ?? false, extra.detail ?? null, H, extra.par ?? null]
  );
  return r.rows[0].id as string;
}
const propose = (db: Db, w: World, r: Parameters<typeof tryAs>[2], nom = 'Bar de la galerie') =>
  tryAs(db, w, r, () => db.query(`insert into public.lieux (nom, type, zone_id, latitude, longitude) values ($1, 'bar', 'centre', 45.507, 6.677)`, [nom]));

describe('lieux · lecture', () => {
  it('tout le monde lit les lieux publiés, sans compte ; personne ne voit les proposés ni les masqués des autres', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const pub = await lieu(db, 'publie');
      const prop = await lieu(db, 'propose', { par: w.ids.membre });
      const masque = await lieu(db, 'masque');
      const pubErrs = await matrix(db, w, { visiteur: true, membre: true, inscrit: true, vacancier: true, vacancierExpire: true, moderateur: true, banni: true },
        async (r) => (await countAs(db, w, r, 'select id from public.lieux where id = $1', [pub])) === 1);
      expect(pubErrs).toEqual([]);
      const hidErrs = await matrix(db, w, { visiteur: false, inscrit: false, vacancier: false, vacancierExpire: false, banni: false, moderateur: true, admin: true },
        async (r) => (await countAs(db, w, r, 'select id from public.lieux where id = any($1)', [[prop, masque]])) === 2);
      expect(hidErrs).toEqual([]);
      // L'auteur voit sa propre proposition (pas le lieu masqué).
      expect(await countAs(db, w, 'membre', 'select id from public.lieux where id = any($1)', [[prop, masque]])).toBe(1);
    });
  });
});

describe('lieux · proposer', () => {
  it('proposition réservée aux comptes saisonniers', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false, admin: true },
        (r) => propose(db, w, r, `Bar de ${r}`));
      expect(errs).toEqual([]);
    });
  });

  it('une proposition reste « proposée », sans tarif saisonnier, au nom de son auteur', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'membre', () => db.query(
        `insert into public.lieux (nom, type, zone_id, latitude, longitude, statut, tarif_saisonnier, detail_tarif, propose_par)
         values ('Bar tricheur', 'bar', 'centre', 45.507, 6.677, 'publie', true, '-50 %', $1)`, [w.ids.inscrit]));
      const row = (await db.query(`select statut, tarif_saisonnier, detail_tarif, propose_par from public.lieux where nom = 'Bar tricheur'`)).rows[0];
      expect(row).toEqual({ statut: 'propose', tarif_saisonnier: false, detail_tarif: null, propose_par: w.ids.membre });
    });
  });

  it('3 propositions par jour et par compte', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'eclaireur' });
      const ins = (n: number) => as(db, { role: 'authenticated', uid }, () => db.query(
        `insert into public.lieux (nom, type, zone_id, latitude, longitude) values ($1, 'service', 'centre', 45.507, 6.677)`, [`Lieu ${n}`]));
      for (let i = 0; i < 3; i++) await ins(i);
      expect(await rejects(db, () => ins(3))).toBe('lieu_limit');
    });
  });

  it('coordonnées hors de la station, lien non https, horaires mal formés : refusés', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const bad = [
        `insert into public.lieux (nom, type, zone_id, latitude, longitude) values ('Paris', 'bar', 'centre', 48.85, 2.35)`,
        `insert into public.lieux (nom, type, zone_id, latitude, longitude, lien) values ('Lien', 'bar', 'centre', 45.5, 6.67, 'javascript:alert(1)')`,
        `insert into public.lieux (nom, type, zone_id, latitude, longitude, horaires) values ('H1', 'bar', 'centre', 45.5, 6.67, '[[["8h","18h"]]]')`,
        `insert into public.lieux (nom, type, zone_id, latitude, longitude, horaires) values ('H2', 'bar', 'centre', 45.5, 6.67, '[[],[],[],[],[],[],[["10:00","10:00"]]]')`,
        `insert into public.lieux (nom, type, zone_id, latitude, longitude, horaires) values ('H3', 'bar', 'centre', 45.5, 6.67, '[[["01:00","02:00"],["03:00","04:00"],["05:00","06:00"],["07:00","08:00"]],[],[],[],[],[],[]]')`
      ];
      for (const sql of bad) expect(await tryAs(db, w, 'membre', () => db.query(sql)), sql).toBe(false);
      expect(await tryAs(db, w, 'membre', () => db.query(`insert into public.lieux (nom, type, zone_id, latitude, longitude, horaires) values ('OK', 'bar', 'centre', 45.5, 6.67, $1::jsonb)`, [H]))).toBe(true);
    });
  });
});

describe('lieux · administration', () => {
  it('valider (publier) : admins seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await lieu(db, 'propose', { par: w.ids.membre });
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, moderateur: false, banni: false, admin: true },
        (r) => tryAs(db, w, r, async () => {
          const res = await db.query(`update public.lieux set statut = 'publie' where id = $1`, [id]);
          if (!res.rowCount) throw new Error('rien');
          await db.query(`update public.lieux set statut = 'propose' where id = $1`, [id]);
        }));
      expect(errs).toEqual([]);
    });
  });

  it('champs de tarif saisonnier : admins seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await lieu(db, 'publie');
      const errs = await matrix(db, w,
        { membre: false, moderateur: false, banni: false, admin: true },
        (r) => tryAs(db, w, r, async () => {
          const res = await db.query(`update public.lieux set tarif_saisonnier = true, detail_tarif = '-10 % avec le pass saisonnier' where id = $1`, [id]);
          if (!res.rowCount) throw new Error('rien');
        }));
      expect(errs).toEqual([]);
      expect(await tryAs(db, w, 'admin', () => db.query(`update public.lieux set detail_tarif = $2 where id = $1`, [id, 'x'.repeat(81)]))).toBe(false);
      expect((await db.query(`select count(*)::int as n from public.audit_log where target_type = 'lieu'`)).rows[0].n).toBeGreaterThan(0);
    });
  });

  it('supprimer : admins seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await lieu(db, 'publie');
      const errs = await matrix(db, w, { visiteur: false, membre: false, moderateur: false, banni: false },
        (r) => tryAs(db, w, r, async () => {
          const res = await db.query('delete from public.lieux where id = $1', [id]);
          if (!res.rowCount) throw new Error('rien');
        }));
      expect(errs).toEqual([]);
      expect(await tryAs(db, w, 'admin', () => db.query('delete from public.lieux where id = $1', [id]))).toBe(true);
    });
  });

  it('signaler une erreur : même circuit ; masquer garde le lieu en base', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await lieu(db, 'publie', { nom: 'Bar faux horaires' });
      const errs = await matrix(db, w, { visiteur: false, banni: false, membre: true, vacancier: true },
        (r) => tryAs(db, w, r, () => db.query(`select public.report_content('lieu', $1, 'other')`, [id])));
      expect(errs).toEqual([]);
      // Pas de masquage automatique pour une erreur de lieu.
      await asRole(db, w, 'inscrit', () => db.query(`select public.report_content('lieu', $1, 'wrong_info')`, [id]));
      expect((await db.query('select statut from public.lieux where id = $1', [id])).rows[0].statut).toBe('publie');
      const q = await asRole(db, w, 'moderateur', () => db.query('select * from public.moderation_queue()'));
      expect(q.rows.find((x) => x.target_type === 'lieu')).toMatchObject({ excerpt: 'Bar faux horaires', reports: 3 });
      await asRole(db, w, 'moderateur', () => db.query(`select public.moderate('lieu', $1, 'hide')`, [id]));
      expect((await db.query('select statut from public.lieux where id = $1', [id])).rows[0].statut).toBe('masque');
      expect(await countAs(db, w, 'visiteur', 'select id from public.lieux where id = $1', [id])).toBe(0);
    });
  });

  it('purge de fin de saison : tarif saisonnier remis à faux partout', async () => {
    await withDb(async (db) => {
      await lieu(db, 'publie', { nom: 'Pub', tarif: true, detail: '-10 %' });
      await as(db, { role: 'service_role' }, () => db.query(`select public.season_purge(now() - interval '30 days')`));
      expect((await db.query('select count(*)::int as n from public.lieux where tarif_saisonnier')).rows[0].n).toBe(0);
    });
  });
});
