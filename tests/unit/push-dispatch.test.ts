import { describe, expect, it, vi } from 'vitest';
import { buildPayload, dispatch, type PushRow } from '../../supabase/functions/_shared/pushDispatch';

const row = (x: Partial<PushRow> = {}): PushRow => ({
  notification_id: 'n1', user_id: 'u1', kind: 'chat', ref_id: 'a1', title: 'Première trace', count: 1, lang: 'fr',
  endpoint: 'https://push.example/1', p256dh: 'k', auth: 'a', ...x
});

describe('push-dispatch', () => {
  it('la notification ne contient que le titre, jamais le texte des messages', () => {
    expect(buildPayload(row({ count: 3 }))).toEqual({ title: 'Première trace', body: '3 nouveaux messages', url: '/activites/a1/chat', tag: 'chat:a1' });
    expect(buildPayload(row({ kind: 'answer', ref_id: 'q1', lang: 'en' }))).toMatchObject({ body: 'New answer', url: '/questions/q1' });
    expect(buildPayload(row({ kind: 'promoted' })).body).toBe('Une place s’est libérée : tu viens !');
  });
  it('retire les abonnements expirés (404 / 410), compte les échecs', async () => {
    const drop = vi.fn(async () => undefined);
    const send = vi.fn(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      if (sub.endpoint.endsWith('down')) throw Object.assign(new Error('down'), { statusCode: 503 });
      return { statusCode: 201 };
    });
    const r = await dispatch([row(), row({ endpoint: 'https://push.example/gone' }), row({ endpoint: 'https://push.example/down' })], { send, dropEndpoint: drop });
    expect(r).toEqual({ sent: 1, dropped: 1, failed: 1 });
    expect(drop).toHaveBeenCalledWith('https://push.example/gone');
  });
});
