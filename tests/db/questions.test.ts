import { describe, expect, it } from 'vitest';
import { withDb, as, rejects } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs, type World } from './fixtures';

const ask = (db: import('./helpers').Db, uid: string | null, title = 'Une navette de nuit pour Belle Plagne ?') =>
  db.query(`insert into public.questions (author_id, title, category, zone_id) values ($1, $2, 'transport', 'belleplagne')`, [uid, title]);
const answer = (db: import('./helpers').Db, w: World, uid: string | null) =>
  db.query(`insert into public.answers (question_id, author_id, body) values ($1, $2, 'Oui, à 23h30.')`, [w.question, uid]);

describe('questions', () => {
  it('tout le monde lit les questions et réponses, sans compte', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: true, membre: true, vacancier: true, vacancierExpire: true, banni: true },
        async (r) => (await countAs(db, w, r, 'select a.id from public.answers a join public.questions q on q.id = a.question_id where q.id = $1', [w.question])) === 1);
      expect(errs).toEqual([]);
    });
  });

  it('seuls les saisonniers qui peuvent écrire posent une question', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false },
        (r) => tryAs(db, w, r, () => ask(db, w.ids[r])));
      expect(errs).toEqual([]);
    });
  });

  it('5 questions par jour, refusé côté base', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'curieux' });
      await as(db, { role: 'authenticated', uid }, async () => {
        for (let i = 0; i < 5; i++) await ask(db, uid, `Question numéro ${i} sur les navettes`);
      });
      expect(await rejects(db, () => as(db, { role: 'authenticated', uid }, () => ask(db, uid)))).toBe('question_limit');
    });
  });

  it('un compte neuf est bridé à 2 questions par jour', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'arrivant', newAccount: true });
      await as(db, { role: 'authenticated', uid }, async () => {
        await ask(db, uid, 'Première question sur la station');
        await ask(db, uid, 'Deuxième question sur la station');
      });
      expect(await rejects(db, () => as(db, { role: 'authenticated', uid }, () => ask(db, uid)))).toBe('question_limit');
    });
  });

  it("on ne pose pas une question au nom d'un autre, ni déjà résolue", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await tryAs(db, w, 'membre', () => ask(db, w.ids.inscrit))).toBe(false);
      await asRole(db, w, 'membre', () => db.query(
        `insert into public.questions (author_id, title, category, status, hidden) values ($1, 'Question forcée en résolue', 'daily', 'resolved', true)`, [w.ids.membre]));
      const q = (await db.query(`select status, hidden from public.questions where title = 'Question forcée en résolue'`)).rows[0];
      expect(q).toEqual({ status: 'open', hidden: false });
    });
  });

  it('suggère des questions proches (recherche plein texte en français)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'inscrit', () => ask(db, w.ids.inscrit, 'Dernière navette Belle Plagne vers Centre, à quelle heure ?'));
      const r = await asRole(db, w, 'visiteur', () => db.query(`select title from public.similar_questions('navettes de nuit pour Belle Plagne')`));
      expect(r.rows.map((x) => x.title)).toContain('Dernière navette Belle Plagne vers Centre, à quelle heure ?');
      const none = await asRole(db, w, 'visiteur', () => db.query(`select title from public.similar_questions('coloc janvier')`));
      expect(none.rowCount).toBe(0);
    });
  });
});

describe('réponses, commentaires, utile', () => {
  it('seuls les saisonniers répondent', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false },
        (r) => tryAs(db, w, r, () => answer(db, w, w.ids[r])));
      expect(errs).toEqual([]);
    });
  });

  it('seuls les saisonniers commentent (un seul niveau)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, vacancier: false, vacancierExpire: false, banni: false },
        (r) => tryAs(db, w, r, () => db.query(`insert into public.answer_comments (answer_id, author_id, body) values ($1, $2, 'Confirmé.')`, [w.answer, w.ids[r]])));
      expect(errs).toEqual([]);
    });
  });

  it('20 réponses et commentaires par jour', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'membre', async () => {
        for (let i = 0; i < 20; i++) await answer(db, w, w.ids.membre);
      });
      expect(await rejects(db, () => asRole(db, w, 'membre', () => answer(db, w, w.ids.membre)))).toBe('answer_limit');
    });
  });

  it('« Utile » : une fois par compte, pas sur sa propre réponse, pas pour un banni ou un séjour fini', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const vote = (r: Parameters<typeof tryAs>[2]) => tryAs(db, w, r, () => db.query(`insert into public.answer_votes (answer_id, user_id) values ($1, $2)`, [w.answer, w.ids[r]]));
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, inscrit: false, vacancier: true, vacancierExpire: false, moderateur: true, banni: false },
        vote);
      expect(errs).toEqual([]);
      expect(await vote('membre')).toBe(false);
      const n = (await db.query('select useful_count from public.answers where id = $1', [w.answer])).rows[0].useful_count;
      expect(n).toBe(3);
    });
  });

  it("seul l'auteur de la question la marque comme résolue, avec une réponse de cette question", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, inscrit: false, vacancier: false, moderateur: false, banni: false, membre: true },
        (r) => tryAs(db, w, r, () => db.query('select public.resolve_question($1, $2)', [w.question, w.answer])));
      expect(errs).toEqual([]);
      const q = (await db.query('select status, chosen_answer_id from public.questions where id = $1', [w.question])).rows[0];
      expect(q).toEqual({ status: 'resolved', chosen_answer_id: w.answer });
    });
  });
});

describe('FAQ', () => {
  it('tout le monde lit la FAQ épinglée ; seuls les admins écrivent', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await db.query(`insert into public.faq_items (category, question, answer) values ('transport', 'Les navettes sont payantes ?', 'Non, gratuites.')`);
      const read = await matrix(db, w, { visiteur: true, membre: true, banni: true },
        async (r) => (await countAs(db, w, r, 'select id from public.faq_items')) === 1);
      expect(read).toEqual([]);
      const write = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, vacancierExpire: false, moderateur: false, banni: false, admin: true },
        (r) => tryAs(db, w, r, () => db.query(`insert into public.faq_items (category, question, answer) values ('work', 'Où trouver du boulot ?', 'Au forum.')`)));
      expect(write).toEqual([]);
      expect((await db.query(`select count(*)::int as n from public.audit_log where action = 'faq_insert'`)).rows[0].n).toBe(2);
    });
  });

  it("une entrée désépinglée n'est visible que de la modération", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await db.query(`insert into public.faq_items (category, question, answer, pinned) values ('transport', 'Brouillon de question', 'Brouillon.', false)`);
      expect(await countAs(db, w, 'visiteur', 'select id from public.faq_items')).toBe(0);
      expect(await countAs(db, w, 'moderateur', 'select id from public.faq_items')).toBe(1);
    });
  });
});

describe('abonnements', () => {
  it("chacun gère seulement ses abonnements ; l'auteur suit sa question d'office", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await countAs(db, w, 'membre', `select 1 from public.subscriptions where kind = 'question'`)).toBe(1);
      expect(await countAs(db, w, 'inscrit', `select 1 from public.subscriptions where kind = 'question'`)).toBe(0);
      expect(await tryAs(db, w, 'inscrit', () => db.query(`insert into public.subscriptions (user_id, kind, target) values ($1, 'zone', 'centre')`, [w.ids.membre]))).toBe(false);
      expect(await tryAs(db, w, 'inscrit', () => db.query(`insert into public.subscriptions (user_id, kind, target) values ($1, 'zone', 'centre')`, [w.ids.inscrit]))).toBe(true);
      expect(await tryAs(db, w, 'visiteur', () => db.query(`select * from public.subscriptions`))).toBe(false);
    });
  });
});
