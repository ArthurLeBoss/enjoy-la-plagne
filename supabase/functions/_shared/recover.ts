/**
 * Logique de la fonction serveur « recover » : pseudo + code de récupération → session.
 * Sans dépendance Deno ni Node : testée dans tests/unit/recover.test.ts, servie par recover/index.ts.
 *
 * Choix J2 (docs/DECISIONS.md) : la session anonyme est liée à un appareil. Pour en ouvrir une ailleurs,
 * le serveur donne au compte un identifiant technique fictif (jamais un vrai email, jamais montré),
 * puis génère un lien magique dont le client échange le jeton (verifyOtp) contre une session.
 */
export type VerifyRow = { result: 'ok' | 'invalid' | 'locked'; user_id: string | null; retry_after_seconds: number };

export type RecoverDeps = {
  verify: (pseudo: string, code: string) => Promise<VerifyRow>;
  ensureTechnicalEmail: (userId: string, email: string) => Promise<void>;
  magicLinkTokenHash: (email: string) => Promise<string>;
  emailDomain: string;
};

export type RecoverResponse = { status: number; body: Record<string, unknown> };

const PSEUDO_RE = /^[A-Za-z0-9._-]{3,20}$/;

export function technicalEmail(userId: string, domain: string): string {
  return `${userId}@${domain}`;
}

export async function handleRecover(input: unknown, deps: RecoverDeps): Promise<RecoverResponse> {
  const b = (input ?? {}) as { pseudo?: unknown; code?: unknown };
  const pseudo = typeof b.pseudo === 'string' ? b.pseudo.trim() : '';
  const code = typeof b.code === 'string' ? b.code.replace(/[\s-]/g, '').toUpperCase() : '';
  if (!PSEUDO_RE.test(pseudo) || !/^[A-Z0-9]{8}$/.test(code)) {
    return { status: 400, body: { result: 'invalid' } };
  }
  const row = await deps.verify(pseudo, code);
  if (row.result === 'locked') return { status: 429, body: { result: 'locked', retryAfterSeconds: row.retry_after_seconds } };
  if (row.result !== 'ok' || !row.user_id) return { status: 401, body: { result: 'invalid' } };
  const email = technicalEmail(row.user_id, deps.emailDomain);
  await deps.ensureTechnicalEmail(row.user_id, email);
  const tokenHash = await deps.magicLinkTokenHash(email);
  return { status: 200, body: { result: 'ok', token_hash: tokenHash } };
}
