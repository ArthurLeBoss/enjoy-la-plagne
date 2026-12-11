// Fonction Supabase (Deno) : envoie les notifications push en attente.
// À appeler chaque minute (Supabase Cron + pg_net), avec la clé service en en-tête :
//   select cron.schedule('push-dispatch', '* * * * *', $$ select net.http_post(
//     url := 'https://<ref>.supabase.co/functions/v1/push-dispatch',
//     headers := jsonb_build_object('Authorization', 'Bearer ' || '<SERVICE_ROLE_KEY>')) $$);
// Secrets : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2.46.2';
import webpush from 'npm:web-push@3.6.7';
import { dispatch, type PushRow } from '../_shared/pushDispatch.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

Deno.serve(async (req) => {
  // Seul l'appel planifié (clé service) peut déclencher l'envoi.
  if (req.headers.get('authorization') !== `Bearer ${serviceKey}`) return new Response('forbidden', { status: 403 });
  const { data, error } = await admin.rpc('push_batch', { p_limit: 200 });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  const result = await dispatch((data ?? []) as PushRow[], {
    send: (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 3600, urgency: 'normal' }),
    dropEndpoint: async (endpoint) => { await admin.rpc('drop_push_endpoint', { p_endpoint: endpoint }); }
  });
  return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
});
