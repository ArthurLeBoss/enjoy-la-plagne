import { describe, expect, it } from 'vitest';
import { withDb, rejects } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs } from './fixtures';
import { as } from './helpers';

describe('signalements', () => {
  it('tout compte non banni signale ; un visiteur ou un banni non', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: true, inscrit: true, vacancier: true, vacancierExpire: true, moderateur: true, banni: false },
        (r) => tryAs(db, w, r, () => db.query(`select public.report_content('activity', $1, 'spam')`, [w.activity])));
      expect(errs).toEqual([]);
    });
  });

  it('seule la modération lit les signalements et le journal', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'membre', () => db.query(`select public.report_content('answer', $1, 'offensive')`, [w.answer]));
      await asRole(db, w, 'moderateur', () => db.query(`select public.dismiss_reports('answer', $1)`, [w.answer]));
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, banni: false, moderateur: true, admin: true },
        async (r) => (await countAs(db, w, r, 'select id from public.reports')) === 1 && (await countAs(db, w, r, 'select id from public.audit_log')) >= 1);
      expect(errs).toEqual([]);
    });
  });

  it('3 signalements distincts masquent un contenu automatiquement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      for (const r of ['membre', 'vacancier', 'organisateur'] as const) {
        await asRole(db, w, r, () => db.query(`select public.report_content('answer', $1, 'spam')`, [w.answer]));
      }
      const a = (await db.query('select hidden, body, hidden_reason from public.answers where id = $1', [w.answer])).rows[0];
      expect(a).toEqual({ hidden: true, body: null, hidden_reason: 'reports' });
      // Le texte n'est pas perdu : rangé hors de portée des clients.
      const vault = (await db.query(`select payload from public.hidden_content where target_type = 'answer' and target_id = $1`, [w.answer])).rows[0];
      expect(vault.payload.body).toBe('Celle de la galerie, oui.');
      expect(await countAs(db, w, 'membre', 'select * from public.hidden_content')).toBe(0);
    });
  });

  it('un même compte ne compte qu’une fois', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      for (let i = 0; i < 3; i++) await asRole(db, w, 'membre', () => db.query(`select public.report_content('answer', $1, 'spam')`, [w.answer]));
      expect((await db.query('select hidden from public.answers where id = $1', [w.answer])).rows[0].hidden).toBe(false);
    });
  });
});

describe('modération', () => {
  it('masquer, démasquer et supprimer : modérateurs et admins seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, vacancierExpire: false, banni: false, organisateur: false, moderateur: true },
        (r) => tryAs(db, w, r, () => db.query(`select public.moderate('question', $1, 'hide')`, [w.question])));
      expect(errs).toEqual([]);
    });
  });

  it('masquer ne supprime pas : démasquer rend le texte, avec une ligne au journal à chaque fois', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'moderateur', async () => {
        await db.query(`select public.moderate('answer', $1, 'hide')`, [w.answer]);
        await db.query(`select public.moderate('answer', $1, 'unhide')`, [w.answer]);
      });
      expect((await db.query('select body, hidden from public.answers where id = $1', [w.answer])).rows[0]).toEqual({ body: 'Celle de la galerie, oui.', hidden: false });
      const log = await db.query(`select action, actor_id from public.audit_log where target_id = $1 order by id`, [w.answer]);
      expect(log.rows).toEqual([{ action: 'hide', actor_id: w.ids.moderateur }, { action: 'unhide', actor_id: w.ids.moderateur }]);
    });
  });

  it('un message masqué reste listé dans le chat, texte vidé', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = await asRole(db, w, 'inscrit', async () => (await db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Forfaits à -50 %') returning id`, [w.activity, w.ids.inscrit])).rows[0].id);
      await asRole(db, w, 'moderateur', () => db.query(`select public.moderate('message', $1, 'hide')`, [id]));
      const seen = await asRole(db, w, 'organisateur', () => db.query('select body, hidden from public.chat_messages where id = $1', [id]));
      expect(seen.rows[0]).toEqual({ body: null, hidden: true });
    });
  });

  it('bannir : admins seulement, avec une ligne au journal', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, vacancier: false, banni: false, moderateur: false },
        (r) => tryAs(db, w, r, () => db.query('select public.ban_user($1, $2)', [w.ids.membre, 'spam'])));
      expect(errs).toEqual([]);
      await asRole(db, w, 'admin', () => db.query('select public.ban_user($1, $2)', [w.ids.membre, 'spam']));
      expect((await db.query(`select count(*)::int as n from public.audit_log where action = 'ban'`)).rows[0].n).toBe(1);
      expect(await rejects(db, () => asRole(db, w, 'admin', () => db.query('select public.ban_user($1)', [w.ids.admin])))).toBe('cannot_ban_self');
    });
  });

  it('changer un rôle : admins seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w, { membre: false, moderateur: false, banni: false, admin: true },
        (r) => tryAs(db, w, r, () => db.query(`select public.set_role($1, 'moderator')`, [w.ids.inscrit])));
      expect(errs).toEqual([]);
    });
  });

  it('un compte banni ne peut plus rien écrire', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const id = w.ids.banni;
      await db.query(`insert into public.activity_members (activity_id, user_id, state) values ($1, $2, 'going')`, [w.activity, id]);
      const attempts: Array<[string, string, unknown[]]> = [
        ['activité', `select public.create_activity('Spam', 'bar', 'centre', 'Bar', now() + interval '1 hour')`, []],
        ['je viens', 'select public.join_activity($1)', [w.seasonalOnly]],
        ['chat', `insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'promo')`, [w.activity, id]],
        ['question', `insert into public.questions (author_id, title, category) values ($1, 'Forfaits pas chers ici', 'deals')`, [id]],
        ['réponse', `insert into public.answers (question_id, author_id, body) values ($1, $2, 'promo')`, [w.question, id]],
        ['utile', `insert into public.answer_votes (answer_id, user_id) values ($1, $2)`, [w.answer, id]],
        ['abonnement', `insert into public.subscriptions (user_id, kind, target) values ($1, 'zone', 'centre')`, [id]],
        ['signalement', `select public.report_content('answer', $1, 'spam')`, [w.answer]],
        ['profil', `update public.profiles set pseudo = 'nouveau_nom' where id = $1`, [id]],
        ['code', 'select public.regenerate_recovery_code()', []]
      ];
      for (const [label, sql, params] of attempts) {
        expect(await tryAs(db, w, 'banni', async () => {
          const r = await db.query(sql, params);
          if (r.command === 'UPDATE' && !r.rowCount) throw new Error('rien');
        }), label).toBe(false);
      }
    });
  });

  it('un vacancier au séjour terminé (+1 jour de grâce) est en lecture seule partout', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      // Séjour fini hier : encore dans le jour de grâce.
      const grace = await createUser(db, { pseudo: 'en_grace', status: 'visitor' });
      await db.query(`select set_config('enjoy.system', 'on', true)`);
      await db.query(`update public.profiles set stay_from = current_date - 5, stay_to = current_date - 1 where id = $1`, [grace]);
      await db.query(`select set_config('enjoy.system', 'off', true)`);
      expect(await (async () => {
        try { await as(db, { role: 'authenticated', uid: grace }, () => db.query('select public.join_activity($1)', [w.activity])); return true; } catch { return false; }
      })()).toBe(true);
      // Séjour fini il y a 3 jours : lecture seule.
      const attempts = [
        ['je viens', 'select public.join_activity($1)', [w.activity]],
        ['utile', `insert into public.answer_votes (answer_id, user_id) values ($1, $2)`, [w.answer, w.ids.vacancierExpire]],
        ['profil', `update public.profiles set zone_id = 'centre' where id = $1`, [w.ids.vacancierExpire]]
      ] as const;
      for (const [label, sql, params] of attempts) {
        expect(await tryAs(db, w, 'vacancierExpire', async () => {
          const r = await db.query(sql, params as unknown as unknown[]);
          if (r.command === 'UPDATE' && !r.rowCount) throw new Error('rien');
        }), label).toBe(false);
      }
    });
  });

  it('la file de modération regroupe les signalements par contenu (modération seulement)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      for (const r of ['membre', 'vacancier'] as const) await asRole(db, w, r, () => db.query(`select public.report_content('activity', $1, 'private')`, [w.activity]));
      const q = await asRole(db, w, 'moderateur', () => db.query('select * from public.moderation_queue()'));
      expect(q.rows[0]).toMatchObject({ target_type: 'activity', reports: 2, author: 'marco.bp', reasons: ['private'] });
      expect(await tryAs(db, w, 'membre', () => db.query('select * from public.moderation_queue()'))).toBe(false);
    });
  });
});
