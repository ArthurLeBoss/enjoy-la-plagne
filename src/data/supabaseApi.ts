import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ApiError, toApiError, type Api } from './api';
import type { Activity, Answer, Author, ChatMessage, Comment, Question } from './types';
import { dateRange } from '../lib/dates';
import type { ZoneId } from '../domain/catalog';

const ACT_COLS = 'id,creator_id,title,category,zone_id,place,starts_at,ends_at,capacity,level,description,visitors_allowed,lang,status,cancel_reason,going_count,waitlist_count,hidden,created_at,lieu_id';
const LIEU_COLS = 'id,nom,type,zone_id,latitude,longitude,description,lien,acces,horaires,horaires_note,tarif_saisonnier,detail_tarif,statut,propose_par,created_at';
const Q_COLS = 'id,author_id,title,detail,category,zone_id,lang,status,chosen_answer_id,answer_count,hidden,created_at';

/** Lève une ApiError si la réponse Supabase contient une erreur. */
function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw toApiError(r.error);
  return r.data;
}

export function createSupabaseApi(url: string, anonKey: string, client?: SupabaseClient): Api {
  const sb = client ?? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'enjoy-auth' } });

  async function authors(ids: string[]): Promise<Map<string, Author>> {
    const uniq = [...new Set(ids.filter(Boolean))];
    if (!uniq.length) return new Map();
    const rows = check(await sb.from('authors').select('id,pseudo,status').in('id', uniq)) as Author[];
    return new Map(rows.map((a) => [a.id, a]));
  }

  async function withCreators(rows: Omit<Activity, 'creator'>[]): Promise<Activity[]> {
    const map = await authors(rows.map((r) => r.creator_id));
    return rows.map((r) => ({ ...r, creator: map.get(r.creator_id) ?? null }));
  }

  async function withAuthors(rows: Omit<Question, 'author'>[]): Promise<Question[]> {
    const map = await authors(rows.map((r) => r.author_id));
    return rows.map((r) => ({ ...r, author: map.get(r.author_id) ?? null }));
  }

  async function uid(): Promise<string | null> {
    const { data } = await sb.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    try {
      return check(await sb.rpc(fn, args)) as T;
    } catch (e) {
      throw toApiError(e);
    }
  }

  const api: Api = {
    kind: 'supabase',
    currentUserId: uid,
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => cb(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },
    async signUpAnonymously(captchaToken) {
      const r = await sb.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined);
      if (r.error) throw toApiError(r.error);
      const id = r.data.user?.id;
      if (!id) throw new ApiError('unknown');
      return id;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async settings() {
      const rows = check(await sb.from('app_settings').select('key,value')) as Array<{ key: string; value: number }>;
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },
    async myProfile() {
      const id = await uid();
      if (!id) return null;
      const r = await sb.from('profiles').select('id,pseudo,zone_id,status,stay_from,stay_to,level,lang,role,banned_at,created_at').eq('id', id).maybeSingle();
      return check(r) as never;
    },
    pseudoAvailable: (pseudo) => rpc<boolean>('pseudo_available', { p_pseudo: pseudo }),
    pseudoSuggestions: (pseudo) => rpc<string[]>('pseudo_suggestions', { p_pseudo: pseudo }),
    async createProfile(p) {
      const id = await uid();
      if (!id) throw new ApiError('auth_required');
      check(await sb.from('profiles').insert({ id, ...p }));
    },
    async updateProfile(patch) {
      const id = await uid();
      if (!id) throw new ApiError('auth_required');
      check(await sb.from('profiles').update(patch).eq('id', id));
    },
    regenerateRecoveryCode: () => rpc<string>('regenerate_recovery_code'),
    async recover(pseudo, code) {
      const r = await sb.functions.invoke('recover', { body: { pseudo, code } });
      if (r.error) {
        const ctx = (r.error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          const body = (await ctx.json().catch(() => null)) as { result?: string; retryAfterSeconds?: number } | null;
          if (body?.result === 'locked') return { result: 'locked', retryAfterSeconds: body.retryAfterSeconds ?? 900 };
          if (body?.result === 'invalid') return { result: 'invalid' };
        }
        throw toApiError(r.error);
      }
      const body = r.data as { result: string; token_hash?: string; retryAfterSeconds?: number };
      if (body.result === 'locked') return { result: 'locked', retryAfterSeconds: body.retryAfterSeconds ?? 900 };
      if (body.result !== 'ok' || !body.token_hash) return { result: 'invalid' };
      const v = await sb.auth.verifyOtp({ token_hash: body.token_hash, type: 'magiclink' });
      if (v.error) throw toApiError(v.error);
      return { result: 'ok' };
    },
    async deleteAccount() {
      await rpc('delete_my_account');
      await sb.auth.signOut();
    },
    async touch() {
      await rpc('touch_last_seen').catch(() => undefined);
    },

    // ---- Activités
    async listActivities(f) {
      const { from, to } = dateRange(f.date);
      let q = sb.from('activities').select(ACT_COLS).gt('ends_at', from.toISOString()).order('starts_at').limit(200);
      if (to) q = q.lt('starts_at', to.toISOString());
      if (f.zone) q = q.eq('zone_id', f.zone);
      if (f.category) q = q.eq('category', f.category);
      if (f.level && f.level !== 'all') q = q.in('level', ['all', f.level]);
      return withCreators(check(await q) as never);
    },
    async getActivity(id) {
      const r = check(await sb.from('activities').select(ACT_COLS).eq('id', id).maybeSingle()) as Omit<Activity, 'creator'> | null;
      if (!r) return null;
      return (await withCreators([r]))[0] ?? null;
    },
    async myMembership(id) {
      const me = await uid();
      if (!me) return null;
      const r = check(await sb.from('activity_members').select('state').eq('activity_id', id).eq('user_id', me).maybeSingle()) as { state: never } | null;
      if (!r) return null;
      const rank = r.state === 'waitlist' ? await rpc<number | null>('waitlist_rank', { p_id: id }) : null;
      return { state: r.state, rank };
    },
    async participants(id) {
      const rows = check(await sb.from('activity_members').select('user_id,state,joined_at').eq('activity_id', id).eq('state', 'going').order('joined_at')) as Array<{ user_id: string; state: never; joined_at: string }>;
      const map = await authors(rows.map((r) => r.user_id));
      return rows.map((r) => ({ ...r, pseudo: map.get(r.user_id)?.pseudo ?? '' }));
    },
    activityLink: (id) => rpc<string | null>('activity_link', { p_id: id }),
    activityHasLink: (id) => rpc<boolean>('activity_has_link', { p_id: id }),
    createActivity: (a) =>
      rpc<string>('create_activity', {
        p_title: a.title, p_category: a.category, p_zone: a.zone_id, p_place: a.place, p_starts_at: a.starts_at, p_ends_at: a.ends_at,
        p_capacity: a.capacity, p_level: a.level, p_description: a.description, p_external_url: a.external_url,
        p_visitors_allowed: a.visitors_allowed, p_lang: a.lang, p_lieu_id: a.lieu_id ?? null
      }),
    cancelActivity: (id, reason) => rpc('cancel_activity', { p_id: id, p_reason: reason }),
    joinActivity: (id) => rpc<'going' | 'waitlist'>('join_activity', { p_id: id }),
    leaveActivity: (id) => rpc('leave_activity', { p_id: id }),
    removeMember: (id, userId) => rpc('remove_member', { p_id: id, p_user: userId }),
    async upcomingByZone() {
      const rows = await rpc<Array<{ zone_id: ZoneId; n: number }>>('upcoming_by_zone');
      return Object.fromEntries(rows.map((r) => [r.zone_id, r.n]));
    },
    async myActivities() {
      const me = await uid();
      if (!me) return [];
      const mem = check(await sb.from('activity_members').select('activity_id,state').eq('user_id', me).in('state', ['going', 'waitlist'])) as Array<{ activity_id: string; state: never }>;
      if (!mem.length) return [];
      const since = new Date(Date.now() - 7 * 86400_000).toISOString();
      const acts = check(await sb.from('activities').select(ACT_COLS).in('id', mem.map((m) => m.activity_id)).gt('ends_at', since).order('starts_at')) as never[];
      const full = await withCreators(acts);
      const st = new Map(mem.map((m) => [m.activity_id, m.state]));
      return full.map((a) => ({ ...a, my_state: st.get(a.id) ?? 'going' }));
    },

    // ---- Chat
    async chatMessages(activityId) {
      const rows = check(await sb.from('chat_messages').select('id,activity_id,author_id,kind,body,system_key,system_pseudo,lang,hidden,created_at').eq('activity_id', activityId).order('created_at').limit(500)) as Array<Omit<ChatMessage, 'author'>>;
      const map = await authors(rows.map((r) => r.author_id ?? ''));
      return rows.map((r) => ({ ...r, author: r.author_id ? map.get(r.author_id)?.pseudo ?? null : null }));
    },
    async sendMessage(activityId, body, lang) {
      const me = await uid();
      check(await sb.from('chat_messages').insert({ activity_id: activityId, author_id: me, body, lang }));
    },
    subscribeChat(activityId, onChange) {
      const ch = sb
        .channel(`chat:${activityId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages', filter: `activity_id=eq.${activityId}` }, () => onChange())
        .subscribe();
      return () => void sb.removeChannel(ch);
    },
    markRead: (activityId) => rpc('mark_chat_read', { p_activity: activityId }),
    async myUnread() {
      const rows = await rpc<Array<{ activity_id: string; unread: number }>>('my_unread');
      return Object.fromEntries(rows.map((r) => [r.activity_id, r.unread]));
    },

    // ---- Questions
    async listQuestions(f) {
      let q = sb.from('questions').select(Q_COLS).order('created_at', { ascending: false }).limit(100);
      if (f.tab === 'unanswered') q = q.eq('answer_count', 0).eq('status', 'open');
      if (f.tab === 'resolved') q = q.eq('status', 'resolved');
      if (f.category) q = q.eq('category', f.category);
      if (f.lang) q = q.eq('lang', f.lang);
      if (f.zone) q = q.eq('zone_id', f.zone);
      return withAuthors(check(await q) as never);
    },
    async searchQuestions(text) {
      return withAuthors(await rpc<never[]>('search_questions', { p_text: text }));
    },
    similarQuestions: (text) => rpc('similar_questions', { p_text: text, p_limit: 3 }),
    async getQuestion(id) {
      const r = check(await sb.from('questions').select(Q_COLS).eq('id', id).maybeSingle()) as Omit<Question, 'author'> | null;
      return r ? (await withAuthors([r]))[0] ?? null : null;
    },
    async answers(questionId) {
      const rows = check(await sb.from('answers').select('id,question_id,author_id,body,lang,useful_count,hidden,hidden_reason,created_at').eq('question_id', questionId).order('created_at')) as Array<Omit<Answer, 'author' | 'comments'>>;
      const ids = rows.map((r) => r.id);
      const comments = ids.length
        ? (check(await sb.from('answer_comments').select('id,answer_id,author_id,body,hidden,created_at').in('answer_id', ids).order('created_at')) as Array<Omit<Comment, 'author'> & { author_id: string }>)
        : [];
      const map = await authors([...rows.map((r) => r.author_id), ...comments.map((c) => c.author_id)]);
      return rows.map((r) => ({
        ...r,
        author: map.get(r.author_id) ?? null,
        comments: comments.filter((c) => c.answer_id === r.id).map((c) => ({ ...c, author: map.get(c.author_id) ?? null }))
      }));
    },
    async myVotes(questionId) {
      const me = await uid();
      if (!me) return [];
      const rows = check(await sb.from('answer_votes').select('answer_id, answers!inner(question_id)').eq('user_id', me).eq('answers.question_id', questionId)) as Array<{ answer_id: string }>;
      return rows.map((r) => r.answer_id);
    },
    async askQuestion(q) {
      const me = await uid();
      const r = check(await sb.from('questions').insert({ ...q, author_id: me }).select('id').single()) as { id: string };
      return r.id;
    },
    async answerQuestion(questionId, body, lang) {
      const me = await uid();
      check(await sb.from('answers').insert({ question_id: questionId, author_id: me, body, lang }));
    },
    async commentAnswer(answerId, body) {
      const me = await uid();
      check(await sb.from('answer_comments').insert({ answer_id: answerId, author_id: me, body }));
    },
    async vote(answerId, on) {
      const me = await uid();
      if (on) check(await sb.from('answer_votes').insert({ answer_id: answerId, user_id: me }));
      else check(await sb.from('answer_votes').delete().eq('answer_id', answerId).eq('user_id', me ?? ''));
    },
    resolveQuestion: (questionId, answerId) => rpc('resolve_question', { p_question: questionId, p_answer: answerId }),
    async subscriptions() {
      return check(await sb.from('subscriptions').select('kind,target')) as never;
    },
    async follow(kind, target, on) {
      const me = await uid();
      if (on) check(await sb.from('subscriptions').upsert({ user_id: me, kind, target }));
      else check(await sb.from('subscriptions').delete().eq('kind', kind).eq('target', target).eq('user_id', me ?? ''));
    },

    // ---- FAQ
    async faq() {
      return check(await sb.from('faq_items').select('id,category,question,answer,lang,pinned,sort,updated_at').order('category').order('sort')) as never;
    },
    async saveFaq(item) {
      if (item.id) check(await sb.from('faq_items').update(item).eq('id', item.id));
      else check(await sb.from('faq_items').insert(item));
    },
    async deleteFaq(id) {
      check(await sb.from('faq_items').delete().eq('id', id));
    },

    // ---- Modération
    report: (type, id, reason) => rpc('report_content', { p_type: type, p_id: id, p_reason: reason }),
    moderationQueue: () => rpc('moderation_queue'),
    moderate: (type, id, action) => rpc('moderate', { p_type: type, p_id: id, p_action: action }),
    dismissReports: (type, id) => rpc('dismiss_reports', { p_type: type, p_id: id }),
    ban: (userId, reason) => rpc('ban_user', { p_user: userId, p_reason: reason }),
    unban: (userId) => rpc('unban_user', { p_user: userId }),
    bannedUsers: () => rpc('banned_users'),

    // ---- Dispos et suggestions (V2)
    async myAvailability() {
      const me = await uid();
      if (!me) return { days: [], visible: false };
      const days = check(await sb.from('availability').select('day').eq('user_id', me).order('day')) as Array<{ day: string }>;
      const pref = check(await sb.from('availability_prefs').select('visible').eq('user_id', me).maybeSingle()) as { visible: boolean } | null;
      return { days: days.map((d) => d.day), visible: !!pref?.visible };
    },
    async setAvailabilityDay(day, on) {
      const me = await uid();
      if (on) check(await sb.from('availability').upsert({ user_id: me, day }));
      else check(await sb.from('availability').delete().eq('user_id', me ?? '').eq('day', day));
    },
    setAvailabilityVisible: (on) => rpc('set_availability_visible', { p_visible: on }),
    freeOn: (day, zone, level) => rpc('free_on', { p_day: day, p_zone: zone, p_level: level }),
    suggestions: () => rpc('availability_suggestions'),

    // ---- Bons plans
    async idees() {
      return check(await sb.from('idees').select('id,titre,categorie,type_lieu_suggere,zone_id,moment,description,places_suggerees').order('titre')) as never;
    },
    async activitiesAtLieu(lieuId) {
      const rows = check(await sb.from('activities').select(ACT_COLS).eq('lieu_id', lieuId).eq('status', 'active').gt('ends_at', new Date().toISOString()).order('starts_at').limit(3)) as Array<Omit<Activity, 'creator'>>;
      const map = await authors(rows.map((r) => r.creator_id));
      return rows.map((r) => ({ ...r, creator: map.get(r.creator_id) ?? null }));
    },
    async lieux() {
      return check(await sb.from('lieux').select(LIEU_COLS).eq('statut', 'publie').order('nom')) as never;
    },
    async lieu(id) {
      return check(await sb.from('lieux').select(LIEU_COLS).eq('id', id).maybeSingle()) as never;
    },
    async proposerLieu(l) {
      const r = check(await sb.from('lieux').insert(l).select('id').single()) as { id: string };
      return r.id;
    },
    async lieuxAdmin() {
      return check(await sb.from('lieux').select(LIEU_COLS).order('statut').order('nom')) as never;
    },
    async saveLieu(id, patch) {
      check(await sb.from('lieux').update(patch).eq('id', id));
    },
    async deleteLieu(id) {
      check(await sb.from('lieux').delete().eq('id', id));
    },

    // ---- Passkeys (V2) : cérémonie WebAuthn via la fonction « passkey »
    async passkeys() {
      return check(await sb.from('passkeys').select('id,label,created_at,last_used_at').order('created_at')) as never;
    },
    async registerPasskey(label) {
      const { startRegistration } = await import('@simplewebauthn/browser');
      const o = await sb.functions.invoke('passkey', { body: { action: 'register-options' } });
      if (o.error) throw toApiError(o.error);
      const { challengeId, options } = o.data as { challengeId: string; options: never };
      const response = await startRegistration({ optionsJSON: options });
      const v = await sb.functions.invoke('passkey', { body: { action: 'register-verify', challengeId, response, label } });
      if (v.error) throw toApiError(v.error);
    },
    async loginWithPasskey() {
      const { startAuthentication } = await import('@simplewebauthn/browser');
      const o = await sb.functions.invoke('passkey', { body: { action: 'login-options' } });
      if (o.error) throw toApiError(o.error);
      const { challengeId, options } = o.data as { challengeId: string; options: never };
      const response = await startAuthentication({ optionsJSON: options });
      const v = await sb.functions.invoke('passkey', { body: { action: 'login-verify', challengeId, response } });
      if (v.error || !(v.data as { token_hash?: string }).token_hash) return { result: 'invalid' };
      const r = await sb.auth.verifyOtp({ token_hash: (v.data as { token_hash: string }).token_hash, type: 'magiclink' });
      if (r.error) throw toApiError(r.error);
      return { result: 'ok' };
    },
    deletePasskey: (id) => rpc('delete_my_passkey', { p_id: id }),

    // ---- Catégories
    async categories() {
      return check(await sb.from('categories').select('id,name_fr,name_en,icon,sort,active,builtin').order('sort')) as never;
    },
    async saveCategory(c, isNew) {
      if (isNew) check(await sb.from('categories').insert(c));
      else check(await sb.from('categories').update({ name_fr: c.name_fr, name_en: c.name_en, icon: c.icon, sort: c.sort, active: c.active }).eq('id', c.id));
    },

    // ---- Notifications
    async notifications() {
      return check(await sb.from('notifications').select('id,kind,ref_id,title,count,updated_at,read_at').order('updated_at', { ascending: false }).limit(50)) as never;
    },
    markNotificationsRead: (kind, refId) => rpc('mark_notifications_read', { p_kind: kind ?? null, p_ref: refId ?? null }),

    // ---- Push
    savePush: (endpoint, p256dh, auth) => rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth }),
    deletePush: (endpoint) => rpc('delete_push_subscription', { p_endpoint: endpoint }),
    hasPush: () => rpc<boolean>('has_push')
  };
  return api;
}
