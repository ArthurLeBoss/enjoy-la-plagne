import pg from 'pg';
import { randomUUID } from 'node:crypto';

let pool: pg.Pool | null = null;
function getPool() {
  if (!pool) pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 4 });
  return pool;
}

export type Db = pg.PoolClient;

/** Exécute fn dans une transaction annulée à la fin : chaque test part d'une base propre. */
export async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    return await fn(client);
  } finally {
    await client.query('rollback').catch(() => undefined);
    client.release();
  }
}

/** Joue la suite en tant que rôle Supabase. Revient en superutilisateur après. */
export async function as<T>(db: Db, who: { role: 'anon' } | { role: 'authenticated'; uid: string } | { role: 'service_role' }, fn: () => Promise<T>): Promise<T> {
  const claims = who.role === 'authenticated' ? { sub: who.uid, role: 'authenticated' } : { role: who.role };
  await db.query('savepoint as_role');
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
  await db.query(`set local role ${who.role}`);
  try {
    const out = await fn();
    await db.query('reset role');
    // L'identité simulée ne doit pas survivre à l'appel (sinon une écriture « serveur » passe pour celle d'un compte).
    await db.query(`select set_config('request.jwt.claims', '', true)`);
    await db.query('release savepoint as_role');
    return out;
  } catch (e) {
    await db.query('rollback to savepoint as_role');
    await db.query('reset role');
    throw e;
  }
}

/** Attend une erreur Postgres et renvoie son message (pour vérifier la règle violée). */
export async function rejects(db: Db, p: () => Promise<unknown>): Promise<string> {
  await db.query('savepoint expect_fail');
  try {
    await p();
  } catch (e) {
    await db.query('rollback to savepoint expect_fail');
    await db.query('reset role');
    return (e as Error).message;
  }
  await db.query('release savepoint expect_fail');
  throw new Error('La requête aurait dû être refusée');
}

export const uuid = () => randomUUID();
