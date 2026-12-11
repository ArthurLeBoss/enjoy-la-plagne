/**
 * Démarre un Postgres 16 jetable, applique la couche Supabase simulée (shim.sql) puis les migrations.
 * Pas de Docker dans l'environnement de build : voir docs/DECISIONS.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const PG_BIN = process.env.PG_BIN ?? '/usr/lib/postgresql/16/bin';
const PORT = Number(process.env.TEST_PG_PORT ?? 54329);
const isRoot = process.getuid?.() === 0;

function run(cmd: string, args: string[]) {
  const full = join(PG_BIN, cmd);
  if (isRoot) return execFileSync('runuser', ['-u', 'postgres', '--', full, ...args], { stdio: 'pipe' });
  return execFileSync(full, args, { stdio: 'pipe' });
}

export default async function setup() {
  if (process.env.TEST_DATABASE_URL) {
    await migrate(process.env.TEST_DATABASE_URL);
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'enjoy-pg-'));
  chmodSync(dir, 0o777);
  const data = join(dir, 'data');
  if (isRoot) execFileSync('chown', ['postgres', dir]);
  run('initdb', ['-D', data, '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--locale=C.UTF-8']);
  run('pg_ctl', ['-D', data, '-o', `-p ${PORT} -k ${dir} -c listen_addresses=localhost -c fsync=off -c timezone=UTC`, '-l', join(dir, 'log'), '-w', 'start']);
  const url = `postgres://postgres@localhost:${PORT}/postgres`;
  process.env.TEST_DATABASE_URL = url;
  await migrate(url);
  return () => {
    try {
      run('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']);
    } finally {
      if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    }
  };
}

async function migrate(url: string) {
  const root = new URL('../../', import.meta.url).pathname;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(readFileSync(join(root, 'tests/db/shim.sql'), 'utf8'));
    const dir = join(root, 'supabase/migrations');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      try {
        await client.query(readFileSync(join(dir, f), 'utf8'));
      } catch (e) {
        throw new Error(`Migration ${f} : ${(e as Error).message}`);
      }
    }
  } finally {
    await client.end();
  }
}
