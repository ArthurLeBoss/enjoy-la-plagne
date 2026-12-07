import { describe, expect, it, vi } from 'vitest';
import { handleRecover, type RecoverDeps } from '../../supabase/functions/_shared/recover';

function deps(row: Awaited<ReturnType<RecoverDeps['verify']>>): RecoverDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    emailDomain: 'users.enjoy.invalid',
    verify: vi.fn(async (p, c) => { calls.push(`verify:${p}:${c}`); return row; }),
    ensureTechnicalEmail: vi.fn(async (u, e) => { calls.push(`email:${u}:${e}`); }),
    magicLinkTokenHash: vi.fn(async () => 'hash123')
  };
}

describe('fonction recover', () => {
  it('pseudo + bon code : jeton de session, identifiant technique fictif', async () => {
    const d = deps({ result: 'ok', user_id: 'u1', retry_after_seconds: 0 });
    const r = await handleRecover({ pseudo: 'marie.v', code: 'abcd efgh' }, d);
    expect(r).toEqual({ status: 200, body: { result: 'ok', token_hash: 'hash123' } });
    expect(d.calls).toEqual(['verify:marie.v:ABCDEFGH', 'email:u1:u1@users.enjoy.invalid']);
  });
  it('mauvais code : pas de jeton, pas de détail', async () => {
    const d = deps({ result: 'invalid', user_id: null, retry_after_seconds: 0 });
    expect(await handleRecover({ pseudo: 'marie.v', code: 'ZZZZZZZZ' }, d)).toEqual({ status: 401, body: { result: 'invalid' } });
    expect(d.magicLinkTokenHash).not.toHaveBeenCalled();
  });
  it('bloqué : renvoie le temps d’attente', async () => {
    const d = deps({ result: 'locked', user_id: null, retry_after_seconds: 840 });
    expect(await handleRecover({ pseudo: 'marie.v', code: 'ABCDEFGH' }, d)).toEqual({ status: 429, body: { result: 'locked', retryAfterSeconds: 840 } });
  });
  it('saisie malformée : refusée sans interroger la base', async () => {
    const d = deps({ result: 'ok', user_id: 'u1', retry_after_seconds: 0 });
    for (const input of [{}, { pseudo: 'x', code: 'ABCDEFGH' }, { pseudo: 'marie.v', code: 'ABC' }, { pseudo: "'; drop", code: 'ABCDEFGH' }]) {
      expect((await handleRecover(input, d)).status).toBe(400);
    }
    expect(d.verify).not.toHaveBeenCalled();
  });
});
