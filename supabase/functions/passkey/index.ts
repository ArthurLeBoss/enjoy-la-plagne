// Fonction Supabase (Deno) : passkeys (WebAuthn) — enregistrement depuis le profil, connexion sans code.
// Secrets : PASSKEY_RP_ID (domaine, ex. enjoy.example), PASSKEY_ORIGIN (https://enjoy.example), ALLOWED_ORIGIN,
// RECOVERY_EMAIL_DOMAIN (voir recover). Activée seulement si VITE_FLAG_V2_PASSKEYS est posé côté client.
import { createClient } from 'npm:@supabase/supabase-js@2.46.2';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse
} from 'npm:@simplewebauthn/server@13.1.1';
import { handlePasskey } from '../_shared/passkey.ts';
import { technicalEmail } from '../_shared/recover.ts';
import { corsHeaders } from '../_shared/cors.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const rpc = async <T>(fn: string, args: Record<string, unknown>) => {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw error;
  return data as T;
};

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'), Deno.env.get('ALLOWED_ORIGIN'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  try {
    // Utilisateur connecté (pour l'enregistrement) : lu depuis le jeton de session.
    const jwt = req.headers.get('authorization')?.replace('Bearer ', '') ?? '';
    const { data: u } = await admin.auth.getUser(jwt);
    const userId = u.user?.id ?? null;
    const pseudo = userId ? ((await admin.from('profiles').select('pseudo').eq('id', userId).maybeSingle()).data?.pseudo ?? null) : null;
    const rpID = Deno.env.get('PASSKEY_RP_ID')!;
    const origin = Deno.env.get('PASSKEY_ORIGIN')!;
    const res = await handlePasskey(await req.json().catch(() => ({})), userId, pseudo, {
      rpID, origin, rpName: 'Enjoy',
      newChallenge: (kind, user, challenge) => rpc<string>('passkey_challenge_new', { p_kind: kind, p_user: user, p_challenge: challenge }),
      takeChallenge: async (id, kind) => (await rpc<Array<{ user_id: string | null; challenge: string }>>('passkey_challenge_take', { p_id: id, p_kind: kind }))[0] ?? null,
      listFor: (id) => rpc('passkey_list_for', { p_user: id }),
      save: (id, c, label) => rpc('passkey_save', { p_user: id, p_credential: c.id, p_public_key: c.publicKey, p_counter: c.counter, p_transports: c.transports, p_label: label }),
      find: async (cid) => (await rpc<Array<{ user_id: string; public_key: string; counter: number; transports: string[]; banned: boolean }>>('passkey_find', { p_credential: cid }))[0] ?? null,
      used: (cid, n) => rpc<boolean>('passkey_used', { p_credential: cid, p_counter: n }),
      async issueSession(id) {
        const email = technicalEmail(id, Deno.env.get('RECOVERY_EMAIL_DOMAIN') ?? 'users.enjoy.invalid');
        const { data } = await admin.auth.admin.getUserById(id);
        if (data.user?.email !== email) await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
        const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
        if (error) throw error;
        return link.properties.hashed_token;
      },
      webauthn: {
        registrationOptions: (o) => generateRegistrationOptions({
          rpName: o.rpName, rpID: o.rpID, userName: o.userName, userID: o.userID, attestationType: 'none',
          excludeCredentials: o.exclude.map((c) => ({ id: c.id, transports: c.transports as never })),
          authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
        }),
        async verifyRegistration(o) {
          const v = await verifyRegistrationResponse({ ...o, response: o.response as never, requireUserVerification: true });
          const c = v.registrationInfo?.credential;
          return { verified: v.verified, credential: c ? { id: c.id, publicKey: b64(c.publicKey), counter: c.counter, transports: c.transports ?? [] } : undefined };
        },
        authenticationOptions: (o) => generateAuthenticationOptions({ rpID: o.rpID, userVerification: 'required' }),
        async verifyAuthentication(o) {
          const v = await verifyAuthenticationResponse({
            response: o.response as never, expectedChallenge: o.expectedChallenge, expectedOrigin: o.expectedOrigin, expectedRPID: o.expectedRPID,
            credential: { id: o.credential.id, publicKey: unb64(o.credential.publicKey), counter: o.credential.counter, transports: o.credential.transports as never },
            requireUserVerification: true
          });
          return { verified: v.verified, newCounter: v.authenticationInfo.newCounter };
        }
      }
    });
    return json(res.status, res.body);
  } catch (_e) {
    return json(500, { error: 'server' });
  }
});
