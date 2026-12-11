import { describe, expect, it } from 'vitest';
import { withDb, as } from './helpers';
import { asRole, countAs, matrix, seedWorld, tryAs } from './fixtures';

const unread = (db: import('./helpers').Db, uid: string | null, kind: string) =>
  db.query(`select count, pushed_at from public.notifications where user_id = $1 and kind = $2 and read_at is null`, [uid, kind]);

describe('notifications', () => {
  it('un message notifie les autres inscrits, pas son auteur, en une seule ligne qui compte', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'inscrit', async () => {
        await db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Un')`, [w.activity, w.ids.inscrit]);
        await db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Deux')`, [w.activity, w.ids.inscrit]);
      });
      expect((await unread(db, w.ids.organisateur, 'chat')).rows).toEqual([{ count: 2, pushed_at: null }]);
      expect((await unread(db, w.ids.inscrit, 'chat')).rowCount).toBe(0);
      expect((await unread(db, w.ids.membre, 'chat')).rowCount).toBe(0);
    });
  });

  it('ouvrir le chat marque la notification lue', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'inscrit', () => db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Salut')`, [w.activity, w.ids.inscrit]));
      await asRole(db, w, 'organisateur', () => db.query('select public.mark_chat_read($1)', [w.activity]));
      expect((await unread(db, w.ids.organisateur, 'chat')).rowCount).toBe(0);
    });
  });

  it("une réponse notifie l'auteur de la question et ceux qui la suivent", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'vacancier', () => db.query(`insert into public.subscriptions (user_id, kind, target) values ($1, 'question', $2)`, [w.ids.vacancier, w.question]));
      await asRole(db, w, 'organisateur', () => db.query(`insert into public.answers (question_id, author_id, body) values ($1, $2, 'Oui')`, [w.question, w.ids.organisateur]));
      expect((await unread(db, w.ids.membre, 'answer')).rowCount).toBe(1);
      expect((await unread(db, w.ids.vacancier, 'answer')).rowCount).toBe(1);
      expect((await unread(db, w.ids.organisateur, 'answer')).rowCount).toBe(0);
    });
  });

  it('annulation et passage de la liste d’attente notifient les personnes concernées', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'membre', () => db.query('select public.join_activity($1)', [w.activity]));
      await asRole(db, w, 'vacancier', () => db.query('select public.join_activity($1)', [w.activity]));
      await asRole(db, w, 'membre', () => db.query('select public.leave_activity($1)', [w.activity]));
      expect((await unread(db, w.ids.vacancier, 'promoted')).rowCount).toBe(1);
      await asRole(db, w, 'organisateur', () => db.query('select public.cancel_activity($1, $2)', [w.activity, 'Vent']));
      expect((await unread(db, w.ids.inscrit, 'cancelled')).rowCount).toBe(1);
      expect((await unread(db, w.ids.organisateur, 'cancelled')).rowCount).toBe(0);
    });
  });

  it('chacun ne lit que ses notifications ; personne côté client n’en crée', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'inscrit', () => db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Salut')`, [w.activity, w.ids.inscrit]));
      const errs = await matrix(db, w, { visiteur: false, membre: false, inscrit: false, moderateur: false, organisateur: true },
        async (r) => (await countAs(db, w, r, `select * from public.notifications where user_id = $1`, [w.ids.organisateur])) === 1);
      expect(errs).toEqual([]);
      expect(await tryAs(db, w, 'membre', () => db.query(`insert into public.notifications (user_id, kind, ref_id, title) values ($1, 'chat', $2, 'x')`, [w.ids.membre, w.activity]))).toBe(false);
      expect(await tryAs(db, w, 'membre', () => db.query(`select public.notify($1, 'chat', $2, 'x')`, [w.ids.organisateur, w.activity]))).toBe(false);
    });
  });

  it('la file d’envoi ne sert chaque lot qu’une fois, au serveur seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'organisateur', () => db.query(`select public.save_push_subscription('https://push.example/o', 'k', 'a')`));
      await asRole(db, w, 'inscrit', () => db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Un')`, [w.activity, w.ids.inscrit]));
      expect(await tryAs(db, w, 'admin', () => db.query('select * from public.push_batch()'))).toBe(false);
      const first = await as(db, { role: 'service_role' }, () => db.query('select * from public.push_batch()'));
      expect(first.rows).toHaveLength(1);
      expect(first.rows[0]).toMatchObject({ kind: 'chat', endpoint: 'https://push.example/o', lang: 'fr' });
      // Nouveau message avant lecture : le compteur monte, pas de nouveau push.
      await asRole(db, w, 'inscrit', () => db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Deux')`, [w.activity, w.ids.inscrit]));
      expect((await as(db, { role: 'service_role' }, () => db.query('select * from public.push_batch()'))).rows).toHaveLength(0);
    });
  });
});
