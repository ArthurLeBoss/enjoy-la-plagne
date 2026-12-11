/**
 * Logique de push-dispatch, sans dépendance Deno : testée dans tests/unit/push-dispatch.test.ts.
 * La notification ne contient jamais le texte d'un message : seulement le titre de la sortie ou de la question.
 */
export type PushRow = {
  notification_id: string;
  user_id: string;
  kind: 'chat' | 'answer' | 'cancelled' | 'changed' | 'promoted';
  ref_id: string;
  title: string;
  count: number;
  lang: 'fr' | 'en';
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type Payload = { title: string; body: string; url: string; tag: string };

const TEXT = {
  fr: {
    chat: (n: number) => (n > 1 ? `${n} nouveaux messages` : 'Nouveau message'),
    answer: (n: number) => (n > 1 ? `${n} nouvelles réponses` : 'Nouvelle réponse'),
    cancelled: () => 'Sortie annulée',
    changed: () => 'Sortie modifiée : vérifie l’heure et le lieu',
    promoted: () => 'Une place s’est libérée : tu viens !'
  },
  en: {
    chat: (n: number) => (n > 1 ? `${n} new messages` : 'New message'),
    answer: (n: number) => (n > 1 ? `${n} new answers` : 'New answer'),
    cancelled: () => 'Plan cancelled',
    changed: () => 'Plan updated: check the time and place',
    promoted: () => 'A spot opened up: you’re in!'
  }
} as const;

export function buildPayload(r: PushRow): Payload {
  const t = TEXT[r.lang] ?? TEXT.fr;
  const url = r.kind === 'chat' ? `/activites/${r.ref_id}/chat` : r.kind === 'answer' ? `/questions/${r.ref_id}` : `/activites/${r.ref_id}`;
  return { title: r.title, body: t[r.kind](r.count), url, tag: `${r.kind}:${r.ref_id}` };
}

export type SendResult = { statusCode: number };
export type DispatchDeps = {
  send: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<SendResult>;
  dropEndpoint: (endpoint: string) => Promise<void>;
};

export async function dispatch(rows: PushRow[], deps: DispatchDeps): Promise<{ sent: number; dropped: number; failed: number }> {
  let sent = 0, dropped = 0, failed = 0;
  for (const r of rows) {
    try {
      await deps.send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify(buildPayload(r)));
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await deps.dropEndpoint(r.endpoint);
        dropped++;
      } else failed++;
    }
  }
  return { sent, dropped, failed };
}
