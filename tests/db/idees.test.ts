import { describe, expect, it } from 'vitest';
import { withDb, rejects, type Db } from './helpers';
import { asRole, countAs, matrix, seedWorld, tryAs } from './fixtures';

async function idee(db: Db, titre: string, actif = true) {
  const r = await db.query(
    `insert into public.idees (titre, categorie, type_lieu_suggere, zone_id, moment, description, actif) values ($1, 'bar', 'bar', 'centre', 'soir', 'Une idée de test.', $2) returning id`,
    [titre, actif]
  );
  return r.rows[0].id as string;
}
async function lieu(db: Db, statut: 'propose' | 'publie' | 'masque', nom = `Lieu ${statut}`) {
  const r = await db.query(`insert into public.lieux (nom, type, zone_id, latitude, longitude, statut) values ($1, 'bar', 'centre', 45.507, 6.677, $2) returning id`, [nom, statut]);
  return r.rows[0].id as string;
}
const createWith = (lieuId: string | null, title = 'Apéro au bar') =>
  `select public.create_activity('${title}', 'bar', 'centre', 'Bar du coin', now() + interval '3 hours', null, 8, 'all', null, null, true, 'fr', ${lieuId ? `'${lieuId}'` : 'null'}) as id`;

describe('idées · lecture et écriture', () => {
  it('tout le monde lit les idées actives (vacanciers et visiteurs compris)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await idee(db, 'Apéro de fin de service');
      const errs = await matrix(db, w, { visiteur: true, membre: true, vacancier: true, vacancierExpire: true, moderateur: true, admin: true, banni: true },
        async (r) => (await countAs(db, w, r, 'select id from public.idees where id = $1', [id])) === 1);
      expect(errs).toEqual([]);
    });
  });

  it('une idée inactive n’est jamais renvoyée, même aux admins', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await idee(db, 'Idée retirée', false);
      const errs = await matrix(db, w, { visiteur: false, membre: false, vacancier: false, moderateur: false, admin: false },
        async (r) => (await countAs(db, w, r, 'select id from public.idees where id = $1', [id])) === 1);
      expect(errs).toEqual([]);
    });
  });

  it('aucun compte n’écrit dans les idées (import serveur seulement)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await idee(db, 'Idée existante');
      const ins = await matrix(db, w, { visiteur: false, membre: false, moderateur: false, admin: false },
        (r) => tryAs(db, w, r, () => db.query(`insert into public.idees (titre, categorie, description) values ('Pirate ${r}', 'bar', 'Texte.')`)));
      expect(ins).toEqual([]);
      for (const r of ['membre', 'admin'] as const) {
        await tryAs(db, w, r, () => db.query(`update public.idees set titre = 'Modifiée' where id = $1`, [id]));
        await tryAs(db, w, r, () => db.query('delete from public.idees where id = $1', [id]));
      }
      expect((await db.query('select titre from public.idees where id = $1', [id])).rows).toEqual([{ titre: 'Idée existante' }]);
    });
  });
});

describe('activités · lien vers un lieu', () => {
  it('lieu_id doit pointer vers un lieu publié (appliqué en base)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const pub = await lieu(db, 'publie');
      const prop = await lieu(db, 'propose');
      const masque = await lieu(db, 'masque');
      const a = await asRole(db, w, 'membre', () => db.query(createWith(pub)));
      expect((await db.query('select lieu_id, place from public.activities where id = $1', [a.rows[0].id])).rows[0]).toEqual({ lieu_id: pub, place: 'Bar du coin' });
      expect(await rejects(db, () => asRole(db, w, 'inscrit', () => db.query(createWith(prop, 'Vers un proposé'))))).toBe('lieu_not_published');
      expect(await rejects(db, () => asRole(db, w, 'inscrit', () => db.query(createWith(masque, 'Vers un masqué'))))).toBe('lieu_not_published');
    });
  });

  it('les règles de création ne changent pas : saisonniers seulement, avec ou sans lieu', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const pub = await lieu(db, 'publie');
      const errs = await matrix(db, w, { visiteur: false, membre: true, inscrit: true, vacancier: false, vacancierExpire: false, banni: false, admin: true },
        (r) => tryAs(db, w, r, () => db.query(createWith(pub, `Sortie ${r}`))));
      expect(errs).toEqual([]);
      // Sans lieu : l'appel historique (12 paramètres) marche toujours.
      expect(await tryAs(db, w, 'membre', () => db.query(`select public.create_activity('Sans lieu', 'bar', 'centre', 'Quelque part', now() + interval '5 hours')`))).toBe(true);
    });
  });

  it('personne ne pose un lieu_id à la main sur une activité', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const pub = await lieu(db, 'publie');
      for (const r of ['organisateur', 'membre', 'admin'] as const) {
        await tryAs(db, w, r, () => db.query('update public.activities set lieu_id = $1 where id = $2', [pub, w.activity]));
      }
      expect((await db.query('select lieu_id from public.activities where id = $1', [w.activity])).rows[0].lieu_id).toBeNull();
    });
  });

  it('lieu masqué ou supprimé : l’activité garde son libellé et perd le lien', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const l1 = await lieu(db, 'publie', 'Bar à masquer');
      const l2 = await lieu(db, 'publie', 'Bar à supprimer');
      const a1 = (await asRole(db, w, 'membre', () => db.query(createWith(l1, 'Sortie 1')))).rows[0].id;
      const a2 = (await asRole(db, w, 'inscrit', () => db.query(createWith(l2, 'Sortie 2')))).rows[0].id;
      await asRole(db, w, 'moderateur', () => db.query(`select public.moderate('lieu', $1, 'hide')`, [l1]));
      await asRole(db, w, 'admin', () => db.query('delete from public.lieux where id = $1', [l2]));
      const rows = (await db.query('select id, lieu_id, place from public.activities where id = any($1) order by title', [[a1, a2]])).rows;
      expect(rows.map((x) => [x.lieu_id, x.place])).toEqual([[null, 'Bar du coin'], [null, 'Bar du coin']]);
    });
  });
});
