/**
 * Logique de la fonction « passkey » (WebAuthn), sans dépendance Deno : testée dans tests/unit/passkey.test.ts.
 * La vérification cryptographique est faite par @simplewebauthn/server, injectée depuis passkey/index.ts.
 */
export type PasskeyDeps = {
  rpID: string;
  origin: string;
  rpName: string;
  newChallenge: (kind: 'register' | 'login', userId: string | null, challenge: string) => Promise<string>;
  takeChallenge: (id: string, kind: 'register' | 'login') => Promise<{ user_id: string | null; challenge: string } | null>;
  listFor: (userId: string) => Promise<Array<{ credential_id: string; transports: string[] }>>;
  save: (userId: string, cred: { id: string; publicKey: string; counter: number; transports: string[] }, label: string | null) => Promise<void>;
  find: (credentialId: string) => Promise<{ user_id: string; public_key: string; counter: number; transports: string[]; banned: boolean } | null>;
  used: (credentialId: string, counter: number) => Promise<boolean>;
  issueSession: (userId: string) => Promise<string>; // renvoie un token_hash échangeable par le client
  webauthn: {
    registrationOptions: (o: { rpName: string; rpID: string; userName: string; userID: Uint8Array; exclude: Array<{ id: string; transports: string[] }> }) => Promise<{ challenge: string } & Record<string, unknown>>;
    verifyRegistration: (o: { response: unknown; expectedChallenge: string; expectedOrigin: string; expectedRPID: string }) => Promise<{ verified: boolean; credential?: { id: string; publicKey: string; counter: number; transports: string[] } }>;
    authenticationOptions: (o: { rpID: string }) => Promise<{ challenge: string } & Record<string, unknown>>;
    verifyAuthentication: (o: { response: unknown; expectedChallenge: string; expectedOrigin: string; expectedRPID: string; credential: { id: string; publicKey: string; counter: number; transports: string[] } }) => Promise<{ verified: boolean; newCounter: number }>;
  };
};

export type PasskeyResult = { status: number; body: Record<string, unknown> };

export async function handlePasskey(input: unknown, userId: string | null, userPseudo: string | null, d: PasskeyDeps): Promise<PasskeyResult> {
  const b = (input ?? {}) as { action?: string; challengeId?: string; response?: { id?: string }; label?: string };
  switch (b.action) {
    case 'register-options': {
      if (!userId || !userPseudo) return { status: 401, body: { error: 'auth_required' } };
      const exclude = (await d.listFor(userId)).map((c) => ({ id: c.credential_id, transports: c.transports }));
      const options = await d.webauthn.registrationOptions({ rpName: d.rpName, rpID: d.rpID, userName: userPseudo, userID: new TextEncoder().encode(userId), exclude });
      const challengeId = await d.newChallenge('register', userId, options.challenge);
      return { status: 200, body: { challengeId, options } };
    }
    case 'register-verify': {
      if (!userId || !b.challengeId) return { status: 401, body: { error: 'auth_required' } };
      const ch = await d.takeChallenge(b.challengeId, 'register');
      if (!ch || ch.user_id !== userId) return { status: 400, body: { error: 'challenge' } };
      const v = await d.webauthn.verifyRegistration({ response: b.response, expectedChallenge: ch.challenge, expectedOrigin: d.origin, expectedRPID: d.rpID });
      if (!v.verified || !v.credential) return { status: 400, body: { error: 'not_verified' } };
      await d.save(userId, v.credential, typeof b.label === 'string' ? b.label.slice(0, 40) : null);
      return { status: 200, body: { ok: true } };
    }
    case 'login-options': {
      const options = await d.webauthn.authenticationOptions({ rpID: d.rpID });
      const challengeId = await d.newChallenge('login', null, options.challenge);
      return { status: 200, body: { challengeId, options } };
    }
    case 'login-verify': {
      if (!b.challengeId || !b.response?.id) return { status: 400, body: { error: 'invalid' } };
      const ch = await d.takeChallenge(b.challengeId, 'login');
      if (!ch) return { status: 400, body: { error: 'challenge' } };
      const cred = await d.find(b.response.id);
      if (!cred || cred.banned) return { status: 401, body: { error: 'invalid' } };
      const v = await d.webauthn.verifyAuthentication({
        response: b.response, expectedChallenge: ch.challenge, expectedOrigin: d.origin, expectedRPID: d.rpID,
        credential: { id: b.response.id, publicKey: cred.public_key, counter: cred.counter, transports: cred.transports }
      });
      if (!v.verified || !(await d.used(b.response.id, v.newCounter))) return { status: 401, body: { error: 'invalid' } };
      return { status: 200, body: { result: 'ok', token_hash: await d.issueSession(cred.user_id) } };
    }
    default:
      return { status: 400, body: { error: 'action' } };
  }
}
