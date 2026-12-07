// Fonction Supabase (Deno) : retrouver son compte avec pseudo + code.
// Secrets attendus (supabase secrets set) : ALLOWED_ORIGIN, RECOVERY_EMAIL_DOMAIN (facultatif).
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.46.2';
import { handleRecover, type VerifyRow } from '../_shared/recover.ts';
import { corsHeaders } from '../_shared/cors.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
});

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'), Deno.env.get('ALLOWED_ORIGIN'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response('method', { status: 405, headers: cors });
  try {
    const input = await req.json().catch(() => ({}));
    const res = await handleRecover(input, {
      emailDomain: Deno.env.get('RECOVERY_EMAIL_DOMAIN') ?? 'users.enjoy.invalid',
      async verify(pseudo, code) {
        const { data, error } = await admin.rpc('verify_recovery', { p_pseudo: pseudo, p_code: code });
        if (error) throw error;
        return (data as VerifyRow[])[0] ?? { result: 'invalid', user_id: null, retry_after_seconds: 0 };
      },
      async ensureTechnicalEmail(userId, email) {
        const { data } = await admin.auth.admin.getUserById(userId);
        if (data.user?.email === email) return;
        const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
        if (error) throw error;
      },
      async magicLinkTokenHash(email) {
        const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
        if (error) throw error;
        return data.properties.hashed_token;
      }
    });
    return new Response(JSON.stringify(res.body), { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch (_e) {
    return new Response(JSON.stringify({ result: 'error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
});
