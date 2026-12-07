import { describe, expect, it } from 'vitest';
import { withDb, as } from './helpers';
import { asRole, countAs, matrix, seedWorld, tryAs } from './fixtures';

const svc = { role: 'service_role' as const };

describe('J13 · passkeys', () => {
  it('le client ne lit ni clé publique, ni compteur, ni défi ; il voit seulement ses passkeys', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await as(db, svc, () => db.query(`select public.passkey_save($1, 'cred-1', 'pk', 0, '{internal}', 'iPhone')`, [w.ids.membre]));
      expect(await tryAs(db, w, 'membre', () => db.query('select public_key, counter from public.passkeys'))).toBe(false);
      const errs = await matrix(db, w, { visiteur: false, inscrit: false, admin: false, membre: true },
        async (r) => (await countAs(db, w, r, 'select id, label from public.passkeys')) === 1);
      expect(errs).toEqual([]);
      expect(await tryAs(db, w, 'admin', () => db.query('select * from public.webauthn_challenges'))).toBe(false);
    });
  });

  it('les fonctions de cérémonie sont réservées au serveur', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      for (const sql of [`select public.passkey_challenge_new('login', null, 'x')`, `select * from public.passkey_find('cred-1')`, `select public.passkey_save($1, 'c', 'p', 0, '{}', null)`]) {
        expect(await tryAs(db, w, 'membre', () => db.query(sql, sql.includes('$1') ? [w.ids.membre] : [])), sql).toBe(false);
      }
    });
  });

  it('un défi sert une seule fois et expire', async () => {
    await withDb(async (db) => {
      const id = (await as(db, svc, () => db.query(`select public.passkey_challenge_new('login', null, 'abc') as id`))).rows[0].id;
      const take = async (kind = 'login') => (await as(db, svc, () => db.query('select * from public.passkey_challenge_take($1, $2)', [id, kind]))).rows;
      expect(await take('register')).toEqual([]);
      expect((await take())[0].challenge).toBe('abc');
      expect(await take()).toEqual([]);
      const old = (await as(db, svc, () => db.query(`select public.passkey_challenge_new('login', null, 'zz') as id`))).rows[0].id;
      await db.query(`update public.webauthn_challenges set expires_at = now() - interval '1 second' where id = $1`, [old]);
      expect((await as(db, svc, () => db.query('select * from public.passkey_challenge_take($1, $2)', [old, 'login']))).rows).toEqual([]);
    });
  });

  it('compteur qui recule = clé clonée : refusée et journalisée', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await as(db, svc, () => db.query(`select public.passkey_save($1, 'cred-2', 'pk', 5, '{}', null)`, [w.ids.membre]));
      const used = async (n: number) => (await as(db, svc, () => db.query('select public.passkey_used($1, $2) as ok', ['cred-2', n]))).rows[0].ok;
      expect(await used(6)).toBe(true);
      expect(await used(6)).toBe(false);
      expect((await db.query(`select count(*)::int as n from public.audit_log where action = 'passkey_counter_replay'`)).rows[0].n).toBe(1);
    });
  });

  it('supprimer une passkey : la sienne seulement', async () => {
    await withDb(async (db) => {
      const w = await seedWorld(db);
      await as(db, svc, () => db.query(`select public.passkey_save($1, 'cred-3', 'pk', 0, '{}', null)`, [w.ids.membre]));
      const id = (await db.query(`select id from public.passkeys where credential_id = 'cred-3'`)).rows[0].id;
      await asRole(db, w, 'inscrit', () => db.query('select public.delete_my_passkey($1)', [id]));
      expect((await db.query(`select count(*)::int as n from public.passkeys`)).rows[0].n).toBe(1);
      await asRole(db, w, 'membre', () => db.query('select public.delete_my_passkey($1)', [id]));
      expect((await db.query(`select count(*)::int as n from public.passkeys`)).rows[0].n).toBe(0);
    });
  });
});
