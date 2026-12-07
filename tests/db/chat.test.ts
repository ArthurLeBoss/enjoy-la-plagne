import { describe, expect, it } from 'vitest';
import { withDb, as, rejects } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs } from './fixtures';

const SEND = (activity: string, author: string | null) => ({
  sql: `insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Je serai là à 8h20.')`,
  params: [activity, author]
});

describe('chat · lecture', () => {
  it("seuls les inscrits lisent le chat (et la modération)", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: true, vacancier: false, vacancierExpire: false, moderateur: true, banni: false, organisateur: true },
        async (r) => (await countAs(db, w, r, 'select id from public.chat_messages where activity_id = $1', [w.activity])) > 0);
      expect(errs).toEqual([]);
    });
  });

  it('une personne en liste d’attente ne lit pas le chat', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      for (const r of ['membre', 'vacancier'] as const) await asRole(db, w, r, () => db.query('select public.join_activity($1)', [w.activity]));
      expect(await countAs(db, w, 'vacancier', 'select id from public.chat_messages where activity_id = $1', [w.activity])).toBe(0);
    });
  });

  it("le chat n'est plus lisible 7 jours après la fin", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await db.query(`update public.activities set starts_at = now() - interval '6 days 4 hours', ends_at = now() - interval '6 days 2 hours' where id = $1`, [w.activity]);
      expect(await countAs(db, w, 'inscrit', 'select id from public.chat_messages where activity_id = $1', [w.activity])).toBeGreaterThan(0);
      await db.query(`update public.activities set starts_at = now() - interval '8 days 4 hours', ends_at = now() - interval '8 days' where id = $1`, [w.activity]);
      expect(await countAs(db, w, 'inscrit', 'select id from public.chat_messages where activity_id = $1', [w.activity])).toBe(0);
    });
  });
});

describe('chat · écriture', () => {
  it('qui peut écrire dans le chat', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      // Le vacancier et le banni rejoignent d'abord (le banni par la base, il ne peut pas le faire lui-même).
      await asRole(db, w, 'vacancier', () => db.query('select public.join_activity($1)', [w.activity]));
      for (const r of ['banni', 'vacancierExpire'] as const) {
        await db.query(`insert into public.activity_members (activity_id, user_id, state) values ($1, $2, 'going')`, [w.activity, w.ids[r]]);
      }
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: true, vacancier: true, vacancierExpire: false, moderateur: false, banni: false, organisateur: true },
        (r) => tryAs(db, w, r, () => { const q = SEND(w.activity, w.ids[r]); return db.query(q.sql, q.params); }));
      expect(errs).toEqual([]);
    });
  });

  it("on ne peut pas écrire au nom d'un autre, ni un message système", async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      expect(await tryAs(db, w, 'inscrit', () => { const q = SEND(w.activity, w.ids.organisateur); return db.query(q.sql, q.params); })).toBe(false);
      expect(await tryAs(db, w, 'inscrit', () => db.query(
        `insert into public.chat_messages (activity_id, author_id, kind, system_key) values ($1, $2, 'system', 'opened')`, [w.activity, w.ids.inscrit]))).toBe(false);
    });
  });

  it('chat fermé : écrire est refusé après la fin (+12 h) et dès l’annulation', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await db.query(`update public.activities set starts_at = now() - interval '15 hours', ends_at = now() - interval '13 hours' where id = $1`, [w.activity]);
      expect(await tryAs(db, w, 'inscrit', () => { const q = SEND(w.activity, w.ids.inscrit); return db.query(q.sql, q.params); })).toBe(false);
      await db.query(`update public.activities set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = $1`, [w.activity]);
      expect(await tryAs(db, w, 'inscrit', () => { const q = SEND(w.activity, w.ids.inscrit); return db.query(q.sql, q.params); })).toBe(true);
      await db.query(`update public.activities set status = 'cancelled' where id = $1`, [w.activity]);
      expect(await tryAs(db, w, 'inscrit', () => { const q = SEND(w.activity, w.ids.inscrit); return db.query(q.sql, q.params); })).toBe(false);
    });
  });

  it('débit limité : 10 messages par minute', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'inscrit', async () => {
        for (let i = 0; i < 10; i++) { const q = SEND(w.activity, w.ids.inscrit); await db.query(q.sql, q.params); }
      });
      expect(await rejects(db, () => asRole(db, w, 'inscrit', () => { const q = SEND(w.activity, w.ids.inscrit); return db.query(q.sql, q.params); }))).toBe('chat_rate_limit');
    });
  });

  it('un compte neuf est bridé à 5 messages par minute', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const uid = await createUser(db, { pseudo: 'tout_neuf', newAccount: true });
      await as(db, { role: 'authenticated', uid }, async () => {
        await db.query('select public.join_activity($1)', [w.activity]);
        for (let i = 0; i < 5; i++) { const q = SEND(w.activity, uid); await db.query(q.sql, q.params); }
      });
      expect(await rejects(db, () => as(db, { role: 'authenticated', uid }, () => { const q = SEND(w.activity, uid); return db.query(q.sql, q.params); }))).toBe('chat_rate_limit');
    });
  });

  it('accès retiré : un inscrit retiré ne lit plus rien', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'organisateur', () => db.query('select public.remove_member($1, $2)', [w.activity, w.ids.inscrit]));
      expect(await countAs(db, w, 'inscrit', 'select id from public.chat_messages where activity_id = $1', [w.activity])).toBe(0);
    });
  });

  it('personne ne modifie ni ne supprime un message', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'inscrit', () => { const q = SEND(w.activity, w.ids.inscrit); return db.query(q.sql, q.params); });
      const errs = await matrix(db, w, { inscrit: false, organisateur: false, moderateur: false },
        (r) => tryAs(db, w, r, async () => {
          const res = await db.query(`update public.chat_messages set body = 'modifié' where author_id = $1`, [w.ids.inscrit]);
          if (!res.rowCount) throw new Error('rien');
        }));
      expect(errs).toEqual([]);
    });
  });

  it('compte les non lus et les remet à zéro à la lecture', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      // Toute la séquence tient dans une transaction (now() figé) : on recule l'inscription.
      await db.query(`update public.activity_members set joined_at = now() - interval '1 minute' where activity_id = $1`, [w.activity]);
      await db.query(`update public.chat_messages set created_at = now() - interval '2 minutes' where activity_id = $1`, [w.activity]);
      await asRole(db, w, 'organisateur', async () => {
        for (let i = 0; i < 2; i++) { const q = SEND(w.activity, w.ids.organisateur); await db.query(q.sql, q.params); }
      });
      const unread = async () => asRole(db, w, 'inscrit', async () => (await db.query('select unread from public.my_unread() where activity_id = $1', [w.activity])).rows[0]?.unread ?? 0);
      expect(await unread()).toBe(2);
      await asRole(db, w, 'inscrit', () => db.query('select public.mark_chat_read($1)', [w.activity]));
      expect(await unread()).toBe(0);
    });
  });
});
