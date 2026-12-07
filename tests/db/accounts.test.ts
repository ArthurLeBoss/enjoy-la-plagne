import { describe, expect, it } from 'vitest';
import { withDb, as, rejects, uuid, type Db } from './helpers';
import { asRole, countAs, createUser, matrix, seedWorld, tryAs } from './fixtures';

async function newAuthUser(db: Db) {
  const id = uuid();
  await db.query('insert into auth.users (id) values ($1)', [id]);
  return id;
}
const insertProfile = (db: Db, id: string, extra = '') =>
  db.query(`insert into public.profiles (id, pseudo, zone_id, status${extra ? ', ' + extra.split('=')[0] : ''}) values ($1, 'marie.v', 'belleplagne', 'seasonal'${extra ? ", '" + extra.split('=')[1] + "'" : ''})`, [id]);

describe('profils', () => {
  it('un compte crée son profil, jamais celui d’un autre', async () => {
    await withDb(async (db) => {
      const me = await newAuthUser(db);
      const other = await newAuthUser(db);
      expect(await rejects(db, () => as(db, { role: 'authenticated', uid: me }, () => insertProfile(db, other)))).toMatch(/row-level security/);
      await as(db, { role: 'authenticated', uid: me }, () => insertProfile(db, me));
    });
  });

  it('le rôle et le bannissement ne se choisissent pas à l’inscription', async () => {
    await withDb(async (db) => {
      const me = await newAuthUser(db);
      await as(db, { role: 'authenticated', uid: me }, () => insertProfile(db, me, 'role=admin'));
      expect((await db.query('select role from public.profiles where id = $1', [me])).rows[0].role).toBe('member');
    });
  });

  it('statut, rôle, dates et bannissement ne sont jamais modifiables par le compte', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      for (const set of [`role = 'admin'`, `status = 'visitor'`, `banned_at = null`, `stay_to = current_date + 30`]) {
        const who = set.startsWith('banned') ? 'banni' : set.startsWith('stay') ? 'vacancier' : 'membre';
        const ok = await tryAs(db, w, who, () => db.query(`update public.profiles set ${set} where id = $1`, [w.ids[who]]));
        expect(ok, set).toBe(false);
      }
      expect(await tryAs(db, w, 'membre', () => db.query(`update public.profiles set zone_id = 'centre', level = 'confirmed' where id = $1`, [w.ids.membre]))).toBe(true);
    });
  });

  it('séjour vacancier : 3 semaines au plus, pas dans le passé', async () => {
    await withDb(async (db) => {
      const me = await newAuthUser(db);
      const ins = (from: string, to: string) => as(db, { role: 'authenticated', uid: me }, () => db.query(
        `insert into public.profiles (id, pseudo, zone_id, status, stay_from, stay_to) values ($1, 'touriste', 'centre', 'visitor', ${from}, ${to})`, [me]));
      expect(await rejects(db, () => ins('current_date', 'current_date + 21'))).toBe('stay_too_long');
      expect(await rejects(db, () => ins('current_date - 9', 'current_date - 2'))).toBe('stay_in_past');
      await ins('current_date', 'current_date + 20');
    });
  });

  it('pseudo unique sans tenir compte de la casse, 3 à 20 caractères sûrs', async () => {
    await withDb(async (db) => {
      await createUser(db, { pseudo: 'Marco' });
      const me = await newAuthUser(db);
      const ins = (p: string) => as(db, { role: 'authenticated', uid: me }, () => db.query(
        `insert into public.profiles (id, pseudo, zone_id, status) values ($1, $2, 'centre', 'seasonal')`, [me, p]));
      expect(await rejects(db, () => ins('marco'))).toMatch(/duplicate|unique/);
      expect(await rejects(db, () => ins('ab'))).toMatch(/check/);
      expect(await rejects(db, () => ins('<script>'))).toMatch(/check/);
      const sugg = (await db.query(`select public.pseudo_suggestions('marco') as s`)).rows[0].s;
      expect(sugg).toHaveLength(2);
    });
  });

  it('chacun lit son profil ; les autres ne voient que pseudo et statut (et la zone s’ils sont connectés)', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const errs = await matrix(db, w,
        { visiteur: false, membre: false, inscrit: false, banni: false, moderateur: true },
        async (r) => (await countAs(db, w, r, 'select stay_to from public.profiles where id = $1', [w.ids.vacancier])) === 1);
      expect(errs).toEqual([]);
      expect(await countAs(db, w, 'vacancier', 'select stay_to from public.profiles where id = $1', [w.ids.vacancier])).toBe(1);
      const pub = await asRole(db, w, 'visiteur', () => db.query('select * from public.authors where id = $1', [w.ids.vacancier]));
      expect(Object.keys(pub.rows[0]).sort()).toEqual(['id', 'pseudo', 'status']);
      expect(await countAs(db, w, 'visiteur', 'select zone_id from public.members')).toBe(0);
      expect(await countAs(db, w, 'membre', 'select zone_id from public.members where id = $1', [w.ids.vacancier])).toBe(1);
    });
  });
});

describe('code de récupération', () => {
  it('8 caractères de l’alphabet sans ambiguïté, stocké haché', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'marie.v' });
      const code = await as(db, { role: 'authenticated', uid }, async () => (await db.query('select public.regenerate_recovery_code() as c')).rows[0].c as string);
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
      const row = (await db.query('select code_hash from public.recovery_codes where user_id = $1', [uid])).rows[0];
      expect(row.code_hash).not.toContain(code);
      expect(row.code_hash).toMatch(/^\$2[aby]\$10\$/);
    });
  });

  it('personne côté client ne lit les codes ni ne vérifie un code', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'membre', () => db.query('select public.regenerate_recovery_code()'));
      const read = await matrix(db, w,
        { visiteur: false, membre: false, moderateur: false, admin: false },
        async (r) => (await countAs(db, w, r, 'select * from public.recovery_codes')) > 0);
      expect(read).toEqual([]);
      const verify = await matrix(db, w, { visiteur: false, membre: false, admin: false },
        (r) => tryAs(db, w, r, () => db.query(`select * from public.verify_recovery('sam.cuisine', 'AAAAAAAA')`)));
      expect(verify).toEqual([]);
    });
  });

  it('le serveur retrouve le compte avec pseudo + code, sans tenir compte de la casse ni des espaces', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'marie.v' });
      const code = await as(db, { role: 'authenticated', uid }, async () => (await db.query('select public.regenerate_recovery_code() as c')).rows[0].c as string);
      const typed = `${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`;
      const r = await as(db, { role: 'service_role' }, () => db.query('select * from public.verify_recovery($1, $2)', ['MARIE.V', typed]));
      expect(r.rows[0]).toMatchObject({ result: 'ok', user_id: uid });
    });
  });

  it('5 essais ratés bloquent 15 minutes, même avec le bon code ensuite', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'marie.v' });
      const code = await as(db, { role: 'authenticated', uid }, async () => (await db.query('select public.regenerate_recovery_code() as c')).rows[0].c as string);
      const verify = async (c: string) => (await as(db, { role: 'service_role' }, () => db.query('select * from public.verify_recovery($1, $2)', ['marie.v', c]))).rows[0];
      for (let i = 0; i < 4; i++) expect((await verify('ZZZZZZZZ')).result).toBe('invalid');
      const fifth = await verify('ZZZZZZZZ');
      expect(fifth).toMatchObject({ result: 'locked', retry_after_seconds: 900 });
      expect((await verify(code)).result).toBe('locked');
      // Le blocage passé, le bon code marche à nouveau.
      await db.query(`update public.recovery_codes set locked_until = now() - interval '1 second' where user_id = $1`, [uid]);
      expect((await verify(code)).result).toBe('ok');
    });
  });

  it('un pseudo inconnu répond comme un mauvais code', async () => {
    await withDb(async (db) => {
      const r = await as(db, { role: 'service_role' }, () => db.query(`select * from public.verify_recovery('personne', 'ABCDEFGH')`));
      expect(r.rows[0].result).toBe('invalid');
    });
  });

  it('régénérer remplace l’ancien code', async () => {
    await withDb(async (db) => {
      const uid = await createUser(db, { pseudo: 'marie.v' });
      const gen = () => as(db, { role: 'authenticated', uid }, async () => (await db.query('select public.regenerate_recovery_code() as c')).rows[0].c as string);
      const first = await gen();
      const second = await gen();
      const verify = async (c: string) => (await as(db, { role: 'service_role' }, () => db.query('select * from public.verify_recovery($1, $2)', ['marie.v', c]))).rows[0].result;
      expect(await verify(first === second ? 'ZZZZZZZZ' : first)).toBe('invalid');
      expect(await verify(second)).toBe('ok');
    });
  });
});

describe('suppression du compte et purge', () => {
  it('la suppression efface toutes les données du compte et libère sa place', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      const uid = w.ids.inscrit as string;
      // 3 places : organisateur, inscrit, membre. Le vacancier attend.
      await asRole(db, w, 'membre', () => db.query('select public.join_activity($1)', [w.activity]));
      await asRole(db, w, 'vacancier', () => db.query('select public.join_activity($1)', [w.activity]));
      await asRole(db, w, 'inscrit', async () => {
        await db.query(`insert into public.chat_messages (activity_id, author_id, body) values ($1, $2, 'Salut')`, [w.activity, uid]);
        await db.query('select public.regenerate_recovery_code()');
        await db.query(`select public.save_push_subscription('https://push.example/abc', 'k', 'a')`);
        await db.query('select public.delete_my_account()');
      });
      const left = await db.query(`
        select (select count(*) from auth.users where id = $1) + (select count(*) from public.profiles where id = $1)
             + (select count(*) from public.chat_messages where author_id = $1) + (select count(*) from public.answers where author_id = $1)
             + (select count(*) from public.activity_members where user_id = $1) + (select count(*) from public.recovery_codes where user_id = $1)
             + (select count(*) from public.push_subscriptions where user_id = $1) as n`, [uid]);
      expect(Number(left.rows[0].n)).toBe(0);
      const promoted = await db.query('select state from public.activity_members where activity_id = $1 and user_id = $2', [w.activity, w.ids.vacancier]);
      expect(promoted.rows[0].state).toBe('going');
      const a = (await db.query('select going_count, waitlist_count from public.activities where id = $1', [w.activity])).rows[0];
      expect(a).toEqual({ going_count: 3, waitlist_count: 0 });
    });
  });

  it('la purge de fin de saison efface messages, inscriptions, activités passées et comptes inactifs', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await db.query(`update public.activities set starts_at = now() - interval '3 days', ends_at = now() - interval '2 days 22 hours' where id = $1`, [w.seasonalOnly]);
      await db.query(`update public.profiles set last_seen_at = now() - interval '60 days' where id = $1`, [w.ids.vacancierExpire]);
      expect(await tryAs(db, w, 'admin', () => db.query(`select public.season_purge(now() - interval '30 days')`))).toBe(false);
      const out = (await as(db, { role: 'service_role' }, () => db.query(`select public.season_purge(now() - interval '30 days') as r`))).rows[0].r;
      expect(out).toMatchObject({ activities: 1, accounts: 1 });
      expect(Number((await db.query('select count(*) from public.chat_messages')).rows[0].count)).toBe(0);
      expect(Number((await db.query('select count(*) from public.activity_members')).rows[0].count)).toBe(0);
    });
  });

  it('les abonnements push ne sont jamais lisibles côté client', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await asRole(db, w, 'membre', () => db.query(`select public.save_push_subscription('https://push.example/m', 'k', 'a')`));
      const errs = await matrix(db, w, { visiteur: false, membre: false, admin: false },
        async (r) => (await countAs(db, w, r, 'select * from public.push_subscriptions')) > 0);
      expect(errs).toEqual([]);
      expect(await asRole(db, w, 'membre', async () => (await db.query('select public.has_push() as h')).rows[0].h)).toBe(true);
    });
  });
});
