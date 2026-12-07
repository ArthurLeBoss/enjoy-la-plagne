import { describe, expect, it, vi } from 'vitest';
import { handlePasskey, type PasskeyDeps } from '../../supabase/functions/_shared/passkey';

function deps(over: Partial<PasskeyDeps> = {}) {
  const challenges = new Map<string, { kind: string; user_id: string | null; challenge: string }>();
  const saved: unknown[] = [];
  const d: PasskeyDeps = {
    rpID: 'enjoy.example', origin: 'https://enjoy.example', rpName: 'Enjoy',
    newChallenge: async (kind, user_id, challenge) => { const id = `c${challenges.size}`; challenges.set(id, { kind, user_id, challenge }); return id; },
    takeChallenge: async (id, kind) => { const c = challenges.get(id); challenges.delete(id); return c && c.kind === kind ? c : null; },
    listFor: async () => [],
    save: async (...a) => { saved.push(a); },
    find: async (id) => (id === 'cred-1' ? { user_id: 'u1', public_key: 'pk', counter: 3, transports: [], banned: false } : id === 'cred-ban' ? { user_id: 'u2', public_key: 'pk', counter: 0, transports: [], banned: true } : null),
    used: vi.fn(async () => true),
    issueSession: vi.fn(async () => 'hash-ok'),
    webauthn: {
      registrationOptions: async () => ({ challenge: 'reg-ch' }),
      verifyRegistration: async (o) => ({ verified: o.expectedChallenge === 'reg-ch', credential: { id: 'cred-new', publicKey: 'pk', counter: 0, transports: ['internal'] } }),
      authenticationOptions: async () => ({ challenge: 'log-ch' }),
      verifyAuthentication: async (o) => ({ verified: o.expectedChallenge === 'log-ch', newCounter: 4 })
    },
    ...over
  };
  return { d, saved };
}

describe('fonction passkey', () => {
  it('enregistrement : réservé au compte connecté, défi lié au compte', async () => {
    const { d, saved } = deps();
    expect((await handlePasskey({ action: 'register-options' }, null, null, d)).status).toBe(401);
    const opt = await handlePasskey({ action: 'register-options' }, 'u1', 'marie.v', d);
    const id = opt.body.challengeId as string;
    expect((await handlePasskey({ action: 'register-verify', challengeId: id, response: {} }, 'u-autre', 'x', d)).status).toBe(400);
    const opt2 = await handlePasskey({ action: 'register-options' }, 'u1', 'marie.v', d);
    const ok = await handlePasskey({ action: 'register-verify', challengeId: opt2.body.challengeId, response: {}, label: 'iPhone' }, 'u1', 'marie.v', d);
    expect(ok).toEqual({ status: 200, body: { ok: true } });
    expect(saved).toHaveLength(1);
  });

  it('connexion : défi à usage unique, session ouverte, compteur vérifié', async () => {
    const { d } = deps();
    const opt = await handlePasskey({ action: 'login-options' }, null, null, d);
    const body = { action: 'login-verify', challengeId: opt.body.challengeId, response: { id: 'cred-1' } };
    expect(await handlePasskey(body, null, null, d)).toEqual({ status: 200, body: { result: 'ok', token_hash: 'hash-ok' } });
    expect(d.used).toHaveBeenCalledWith('cred-1', 4);
    expect((await handlePasskey(body, null, null, d)).status).toBe(400); // défi déjà utilisé
  });

  it('refuse un compte banni, une clé inconnue, un compteur rejoué', async () => {
    for (const [cred, extra] of [['cred-ban', {}], ['cred-inconnue', {}], ['cred-1', { used: async () => false }]] as const) {
      const { d } = deps(extra as Partial<PasskeyDeps>);
      const opt = await handlePasskey({ action: 'login-options' }, null, null, d);
      const r = await handlePasskey({ action: 'login-verify', challengeId: opt.body.challengeId, response: { id: cred } }, null, null, d);
      expect(r.status, cred).toBe(401);
      expect(d.issueSession).not.toHaveBeenCalled();
    }
  });
});
