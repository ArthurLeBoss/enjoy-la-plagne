import { as, type Db, uuid } from './helpers';

export type Role = 'visiteur' | 'membre' | 'inscrit' | 'vacancier' | 'vacancierExpire' | 'moderateur' | 'banni';
export const ROLES: Role[] = ['visiteur', 'membre', 'inscrit', 'vacancier', 'vacancierExpire', 'moderateur', 'banni'];

type UserOpts = {
  pseudo: string;
  status?: 'seasonal' | 'visitor';
  role?: 'member' | 'moderator' | 'admin';
  banned?: boolean;
  expired?: boolean;
  newAccount?: boolean;
};

/** Crée un compte directement en base (hors règles, comme le ferait l'auth Supabase + un admin). */
export async function createUser(db: Db, o: UserOpts): Promise<string> {
  const id = uuid();
  await db.query('insert into auth.users (id) values ($1)', [id]);
  await db.query(`select set_config('enjoy.system', 'on', true)`);
  const visitor = o.status === 'visitor';
  await db.query(
    `insert into public.profiles (id, pseudo, zone_id, status, stay_from, stay_to, role, banned_at, created_at)
     values ($1, $2, 'belleplagne', $3,
       case when $4 then (case when $5 then current_date - 10 else current_date - 2 end) end,
       case when $4 then (case when $5 then current_date - 3 else current_date + 5 end) end,
       $6, case when $7 then now() end, case when $8 then now() else now() - interval '2 days' end)`,
    [id, o.pseudo, o.status ?? 'seasonal', visitor, !!o.expired, o.role ?? 'member', !!o.banned, !!o.newAccount]
  );
  await db.query(`select set_config('enjoy.system', 'off', true)`);
  return id;
}

export type World = {
  ids: Record<Role | 'organisateur' | 'admin', string | null>;
  activity: string; // active, ouverte aux vacanciers, 3 places, lien externe
  seasonalOnly: string; // réservée aux saisonniers
  question: string;
  answer: string;
};

/** Monde de test : un compte par rôle, une activité avec un inscrit, une question avec une réponse. */
export async function seedWorld(db: Db): Promise<World> {
  const organisateur = await createUser(db, { pseudo: 'marco.bp' });
  const membre = await createUser(db, { pseudo: 'sam.cuisine' });
  const inscrit = await createUser(db, { pseudo: 'lea_snow' });
  const vacancier = await createUser(db, { pseudo: 'jake_uk', status: 'visitor' });
  const vacancierExpire = await createUser(db, { pseudo: 'old_tourist', status: 'visitor', expired: true });
  const moderateur = await createUser(db, { pseudo: 'modo', role: 'moderator' });
  const admin = await createUser(db, { pseudo: 'arthur', role: 'admin' });
  const banni = await createUser(db, { pseudo: 'promo_ski', banned: true });

  const activity = await as(db, { role: 'authenticated', uid: organisateur }, async () => {
    const r = await db.query(
      `select public.create_activity('Première trace avant le service', 'ski', 'belleplagne', 'Front de neige',
        now() + interval '1 day', now() + interval '1 day 2 hours', 3, 'confirmed', 'Retour 10h30 pile.', 'https://chat.whatsapp.com/abc', true) as id`
    );
    return r.rows[0].id as string;
  });
  const seasonalOnly = await as(db, { role: 'authenticated', uid: organisateur }, async () => {
    const r = await db.query(
      `select public.create_activity('Rando à la frontale', 'ski', 'bellecote', 'Bas de la piste de luge',
        now() + interval '2 days', null, 6, 'intermediate', null, null, false) as id`
    );
    return r.rows[0].id as string;
  });
  await as(db, { role: 'authenticated', uid: inscrit }, () => db.query('select public.join_activity($1)', [activity]));

  const question = await as(db, { role: 'authenticated', uid: membre }, async () => {
    const r = await db.query(
      `insert into public.questions (author_id, title, category, zone_id) values ($1, 'Une laverie ouverte le dimanche à Plagne Centre ?', 'daily', 'centre') returning id`,
      [membre]
    );
    return r.rows[0].id as string;
  });
  const answer = await as(db, { role: 'authenticated', uid: inscrit }, async () => {
    const r = await db.query(`insert into public.answers (question_id, author_id, body) values ($1, $2, 'Celle de la galerie, oui.') returning id`, [question, inscrit]);
    return r.rows[0].id as string;
  });

  return {
    ids: { visiteur: null, membre, inscrit, vacancier, vacancierExpire, moderateur, banni, organisateur, admin },
    activity,
    seasonalOnly,
    question,
    answer
  };
}

/** Joue fn en tant que rôle du monde de test (visiteur = anon). */
export function asRole<T>(db: Db, w: World, role: Role | 'organisateur' | 'admin', fn: () => Promise<T>): Promise<T> {
  const id = w.ids[role];
  return id ? as(db, { role: 'authenticated', uid: id }, fn) : as(db, { role: 'anon' }, fn);
}

/** Essaie fn ; renvoie true si ça passe, false si la base refuse. */
export async function tryAs(db: Db, w: World, role: Role | 'organisateur' | 'admin', fn: () => Promise<unknown>): Promise<boolean> {
  await db.query('savepoint try_as');
  try {
    await asRole(db, w, role, fn);
    await db.query('release savepoint try_as');
    return true;
  } catch {
    await db.query('rollback to savepoint try_as');
    await db.query('reset role');
    return false;
  }
}

/** Nombre de lignes visibles par un rôle. */
export async function countAs(db: Db, w: World, role: Role | 'organisateur' | 'admin', sql: string, params: unknown[] = []): Promise<number> {
  // Un refus de permission compte comme « rien de visible ».
  await db.query('savepoint count_as');
  try {
    const n = await asRole(db, w, role, async () => (await db.query(sql, params)).rowCount ?? 0);
    await db.query('release savepoint count_as');
    return n;
  } catch (e) {
    await db.query('rollback to savepoint count_as');
    await db.query('reset role');
    if (/permission denied/.test((e as Error).message)) return 0;
    throw e;
  }
}

/** Exécute une matrice rôle → attendu et renvoie les écarts (vide = tout bon). */
export async function matrix(
  _db: Db,
  _w: World,
  expected: Partial<Record<Role | 'organisateur' | 'admin', boolean>>,
  attempt: (role: Role | 'organisateur' | 'admin') => Promise<boolean>
): Promise<string[]> {
  const errs: string[] = [];
  for (const [role, want] of Object.entries(expected) as Array<[Role, boolean]>) {
    const got = await attempt(role);
    if (got !== want) errs.push(`${role}: attendu ${want ? 'autorisé' : 'refusé'}, obtenu ${got ? 'autorisé' : 'refusé'}`);
  }
  return errs;
}
