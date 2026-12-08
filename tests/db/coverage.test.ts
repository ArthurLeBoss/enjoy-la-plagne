import { describe, expect, it } from 'vitest';
import { withDb } from './helpers';

describe('garde-fous globaux', () => {
  it('toutes les tables du schéma public ont la RLS activée', async () => {
    await withDb(async (db) => {
      const r = await db.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
      expect(r.rows.map((x) => x.relname)).toEqual([]);
    });
  });

  it('les fonctions internes ne sont pas appelables par anon ni authenticated', async () => {
    await withDb(async (db) => {
      const internal = ['audit', 'chat_system', 'promote_waitlist', 'refresh_activity_counts', 'set_hidden', 'content_author', 'answers_today', 'verify_recovery', 'season_purge', 'backup_export', 'notify', 'push_batch', 'drop_push_endpoint', 'purge_notifications', 'purge_availability', 'passkey_challenge_new', 'passkey_challenge_take', 'passkey_save', 'passkey_find', 'passkey_used', 'passkey_list_for', 'purge_tarifs', 'lieux_unlink', 'activities_lieu_check'];
      const r = await db.query(`select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = any($1)`, [internal]);
      expect(r.rows.length).toBe(internal.length);
      expect(r.rows.filter((x) => x.anon || x.auth).map((x) => x.proname)).toEqual([]);
    });
  });

  it('les fonctions security definer fixent leur search_path', async () => {
    await withDb(async (db) => {
      const r = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
      expect(r.rows.map((x) => x.proname)).toEqual([]);
    });
  });

  it("aucune colonne de donnée personnelle (email, téléphone, âge, employeur) dans le schéma public", async () => {
    await withDb(async (db) => {
      const r = await db.query(`select table_name, column_name from information_schema.columns where table_schema = 'public'
        and column_name ~* '(email|phone|tel|telephone|age|birth|naissance|employer|employeur)'`);
      expect(r.rows).toEqual([]);
    });
  });
});
