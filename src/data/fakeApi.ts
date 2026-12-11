/**
 * API en mémoire : tests d'écrans, parcours e2e et mode démo (VITE_DATA_SOURCE=fake).
 * Elle reproduit les règles principales pour que l'interface réagisse comme avec la vraie base,
 * mais la sécurité réelle est celle de la base (tests/db). Jamais utilisée en production.
 */
import { ApiError, type Api } from './api';
import type {
  AppNotification, NotificationKind, CategoryRow, Idee, Lieu,
  Activity, Answer, BannedUser, ChatMessage, Comment, FaqItem, MemberState, NewActivity, Profile, Question, QueueItem,
  ReportTarget, Subscription
} from './types';
import { dateRange, zonedToUtc, localDay, addDays } from '../lib/dates';
import type { ZoneId } from '../domain/catalog';

type Member = { activity_id: string; user_id: string; state: MemberState; joined_at: string };
type Report = { reporter: string; type: ReportTarget; id: string; reason: string; open: boolean; at: string };

export { DEFAULT_SETTINGS } from './defaults';
import { DEFAULT_SETTINGS } from './defaults';

export const BUILTIN_CATEGORIES: CategoryRow[] = [
  { id: 'ski', name_fr: 'Ski / snow', name_en: 'Ski / snowboard', icon: 'ski', sort: 1, active: true, builtin: true },
  { id: 'sport', name_fr: 'Sport', name_en: 'Sport', icon: 'sport', sort: 2, active: true, builtin: true },
  { id: 'bar', name_fr: 'Bar', name_en: 'Bar', icon: 'bar', sort: 3, active: true, builtin: true },
  { id: 'soiree', name_fr: 'Soirée', name_en: 'Night out', icon: 'soiree', sort: 4, active: true, builtin: true },
  { id: 'autre', name_fr: 'Autre', name_en: 'Other', icon: 'dots', sort: 99, active: true, builtin: true }
];

let seq = 0;
const id = (p: string) => `${p}-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type FakeState = {
  now: () => Date;
  me: string | null;
  profiles: Profile[];
  codes: Map<string, { code: string; fails: number; lockedUntil: number }>;
  activities: Activity[];
  links: Map<string, string>;
  members: Member[];
  messages: ChatMessage[];
  reads: Map<string, string>;
  questions: Question[];
  answers: Answer[];
  votes: Set<string>;
  faq: FaqItem[];
  subs: Array<Subscription & { user: string }>;
  reports: Report[];
  push: Set<string>;
  notifs: Array<AppNotification & { user: string }>;
  categories: CategoryRow[];
  lieux: Lieu[];
  idees: (Idee & { actif: boolean })[];
  avail: Array<{ user: string; day: string }>;
  passkeys: Array<{ id: string; user: string; label: string | null; created_at: string; last_used_at: string | null }>;
  /** Démo et tests : identifiant de compte que l'authentificateur simulé renvoie. */
  deviceKey: string | null;
  availVisible: Set<string>;
  settings: Record<string, number>;
  failNext: string | null;
};

export function emptyState(now: () => Date = () => new Date()): FakeState {
  return {
    now, me: null, profiles: [], codes: new Map(), activities: [], links: new Map(), members: [], messages: [], reads: new Map(),
    questions: [], answers: [], votes: new Set(), faq: [], subs: [], reports: [], push: new Set(), notifs: [], categories: BUILTIN_CATEGORIES.map((c) => ({ ...c })), lieux: [], idees: [], avail: [], availVisible: new Set(), passkeys: [], deviceKey: null, settings: { ...DEFAULT_SETTINGS }, failNext: null
  };
}

export function createFakeApi(s: FakeState = emptyState(), opts: { ownSession?: boolean } = {}): Api & { state: FakeState } {
  // Session : partagée avec l'état (tests simples) ou propre à cette instance (deux « navigateurs »).
  let ownMe = s.me;
  const sess = {
    get me(): string | null { return opts.ownSession ? ownMe : s.me; },
    set me(v: string | null) { if (opts.ownSession) ownMe = v; else s.me = v; }
  };
  // Les abonnés au chat sont partagés entre instances qui partagent l'état.
  const shared = s as FakeState & { __chat?: Map<string, Set<() => void>> };
  shared.__chat ??= new Map();
  const listeners = new Set<(u: string | null) => void>();
  const chatListeners = shared.__chat;
  const nowIso = () => s.now().toISOString();
  const me = () => s.profiles.find((p) => p.id === sess.me) ?? null;
  const author = (uid: string | null) => {
    const p = s.profiles.find((x) => x.id === uid);
    return p ? { id: p.id, pseudo: p.pseudo, status: p.status } : null;
  };
  const expired = (p: Profile) => p.status === 'visitor' && !!p.stay_to && localDay(s.now()) > addDays(p.stay_to, s.settings.visitor_grace_days ?? 1);
  const isNew = (p: Profile) => s.now().getTime() - new Date(p.created_at).getTime() < (s.settings.new_account_hours ?? 3) * 3600_000;
  const limit = (p: Profile, k: string) => (isNew(p) ? s.settings[`new_${k}`] : s.settings[k]) ?? 0;
  const isMod = () => { const p = me(); return !!p && !p.banned_at && (p.role === 'moderator' || p.role === 'admin'); };
  const isAdmin = () => { const p = me(); return !!p && !p.banned_at && p.role === 'admin'; };
  const canWrite = () => { const p = me(); if (!p || p.banned_at || expired(p)) throw new ApiError('not_allowed'); return p; };
  const canPublish = () => { const p = canWrite(); if (p.status !== 'seasonal') throw new ApiError('not_allowed'); return p; };
  const going = (a: string, u: string | null) => !!u && s.members.some((m) => m.activity_id === a && m.user_id === u && m.state === 'going');
  const dayStart = () => zonedToUtc(localDay(s.now()), '00:00').getTime();
  const maybeFail = () => { if (s.failNext) { const c = s.failNext; s.failNext = null; throw new ApiError(c as never); } };
  const tick = async () => { await Promise.resolve(); };
  const emitChat = (a: string) => chatListeners.get(a)?.forEach((cb) => cb());
  function notify(user: string, kind: NotificationKind, ref: string, title: string) {
    const ex = s.notifs.find((n) => n.user === user && n.kind === kind && n.ref_id === ref && !n.read_at);
    if (ex) { ex.count += 1; ex.updated_at = nowIso(); return; }
    s.notifs.push({ id: id('n'), user, kind, ref_id: ref, title, count: 1, updated_at: nowIso(), read_at: null });
  }

  function refresh(aid: string) {
    const a = s.activities.find((x) => x.id === aid);
    if (!a) return;
    a.going_count = s.members.filter((m) => m.activity_id === aid && m.state === 'going').length;
    a.waitlist_count = s.members.filter((m) => m.activity_id === aid && m.state === 'waitlist').length;
  }
  function system(aid: string, key: 'opened' | 'joined' | 'cancelled', uid: string | null) {
    s.messages.push({ id: id('m'), activity_id: aid, author_id: null, author: null, kind: 'system', body: null, system_key: key, system_pseudo: author(uid)?.pseudo ?? null, lang: 'fr', hidden: false, created_at: nowIso() });
    emitChat(aid);
  }
  function promote(aid: string) {
    const a = s.activities.find((x) => x.id === aid);
    if (!a || a.status !== 'active') return refresh(aid);
    const wait = s.members.filter((m) => m.activity_id === aid && m.state === 'waitlist').sort((x, y) => x.joined_at.localeCompare(y.joined_at));
    for (const m of wait) {
      const g = s.members.filter((x) => x.activity_id === aid && x.state === 'going').length;
      if (a.capacity !== null && g >= a.capacity) break;
      m.state = 'going';
      notify(m.user_id, 'promoted', aid, a.title);
      system(aid, 'joined', m.user_id);
    }
    refresh(aid);
  }
  function hide(type: ReportTarget, tid: string, on: boolean, reason: 'moderation' | 'reports' | null) {
    if (type === 'activity') { const a = s.activities.find((x) => x.id === tid); if (a) a.hidden = on; }
    if (type === 'question') { const q = s.questions.find((x) => x.id === tid); if (q) q.hidden = on; }
    if (type === 'message') { const m = s.messages.find((x) => x.id === tid); if (m) m.hidden = on; }
    if (type === 'answer') { const a = s.answers.find((x) => x.id === tid); if (a) { a.hidden = on; a.hidden_reason = on ? reason : null; } }
    if (type === 'comment') for (const a of s.answers) for (const c of a.comments) if (c.id === tid) c.hidden = on;
    if (type === 'lieu') { const l = s.lieux.find((x) => x.id === tid); if (l) { l.statut = on ? 'masque' : 'publie'; unlink(); } }
  }
  /** Comme la base : une activité ne reste liée qu'à un lieu publié. */
  function unlink() {
    for (const a of s.activities) if (a.lieu_id && !s.lieux.some((l) => l.id === a.lieu_id && l.statut === 'publie')) a.lieu_id = null;
  }
  const visibleAct = (a: Activity) => !a.hidden || isMod();

  const api: Api & { state: FakeState } = {
    kind: 'fake',
    state: s,
    async currentUserId() { await tick(); return sess.me; },
    onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    async signUpAnonymously() {
      await tick(); maybeFail();
      sess.me = id('u');
      listeners.forEach((cb) => cb(sess.me));
      return sess.me;
    },
    async signOut() { sess.me = null; listeners.forEach((cb) => cb(null)); },
    async settings() { return { ...s.settings }; },
    async myProfile() { await tick(); const p = me(); return p ? { ...p } : null; },
    async pseudoAvailable(p) { await tick(); return !s.profiles.some((x) => x.pseudo.toLowerCase() === p.toLowerCase()); },
    async pseudoSuggestions(p) {
      const out: string[] = [];
      for (const c of [`${p}2`, `${p}73`, `${p}.lp`, `${p}_bp`]) if (out.length < 2 && !s.profiles.some((x) => x.pseudo.toLowerCase() === c.toLowerCase())) out.push(c);
      return out;
    },
    async createProfile(p) {
      await tick(); maybeFail();
      if (!sess.me) throw new ApiError('auth_required');
      if (s.profiles.some((x) => x.pseudo.toLowerCase() === p.pseudo.toLowerCase())) throw new ApiError('pseudo_taken');
      if (p.status === 'visitor' && p.stay_from && p.stay_to) {
        if (p.stay_to < localDay(s.now())) throw new ApiError('stay_in_past');
        const days = (Date.parse(p.stay_to) - Date.parse(p.stay_from)) / 86400_000 + 1;
        if (days > (s.settings.visitor_max_days ?? 21)) throw new ApiError('stay_too_long');
      }
      s.profiles.push({ id: sess.me, ...p, level: null, role: 'member', banned_at: null, created_at: nowIso() });
    },
    async updateProfile(patch) { const p = canWrite(); Object.assign(p, patch); },
    async regenerateRecoveryCode() {
      const p = me(); if (!p || p.banned_at) throw new ApiError('not_allowed');
      let code = ''; while (code.length < 8) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
      s.codes.set(p.id, { code, fails: 0, lockedUntil: 0 });
      return code;
    },
    async recover(pseudo, code) {
      await tick(); maybeFail();
      const p = s.profiles.find((x) => x.pseudo.toLowerCase() === pseudo.trim().toLowerCase());
      const rc = p && s.codes.get(p.id);
      if (!p || !rc) return { result: 'invalid' };
      const t = s.now().getTime();
      if (rc.lockedUntil > t) return { result: 'locked', retryAfterSeconds: Math.ceil((rc.lockedUntil - t) / 1000) };
      if (code.replace(/[\s-]/g, '').toUpperCase() === rc.code) {
        rc.fails = 0; sess.me = p.id; listeners.forEach((cb) => cb(sess.me));
        return { result: 'ok' };
      }
      rc.fails += 1;
      if (rc.fails >= (s.settings.recovery_max_attempts ?? 5)) {
        rc.fails = 0; rc.lockedUntil = t + (s.settings.recovery_lock_minutes ?? 15) * 60_000;
        return { result: 'locked', retryAfterSeconds: (s.settings.recovery_lock_minutes ?? 15) * 60 };
      }
      return { result: 'invalid' };
    },
    async deleteAccount() {
      const uid = sess.me; if (!uid) throw new ApiError('auth_required');
      const mine = s.activities.filter((a) => a.creator_id === uid).map((a) => a.id);
      s.activities = s.activities.filter((a) => a.creator_id !== uid);
      const touched = new Set(s.members.filter((m) => m.user_id === uid).map((m) => m.activity_id));
      s.members = s.members.filter((m) => m.user_id !== uid && !mine.includes(m.activity_id));
      s.messages = s.messages.filter((m) => m.author_id !== uid && !mine.includes(m.activity_id));
      s.questions = s.questions.filter((q) => q.author_id !== uid);
      s.answers = s.answers.filter((a) => a.author_id !== uid);
      s.profiles = s.profiles.filter((p) => p.id !== uid);
      s.codes.delete(uid);
      s.subs = s.subs.filter((x) => x.user !== uid);
      touched.forEach(promote);
      await api.signOut();
    },
    async touch() { /* rien */ },

    async listActivities(f) {
      await tick(); maybeFail();
      const { from, to } = dateRange(f.date, s.now());
      return s.activities
        .filter(visibleAct)
        .filter((a) => new Date(a.ends_at) > from && (!to || new Date(a.starts_at) < to))
        .filter((a) => (!f.zone || a.zone_id === f.zone) && (!f.category || a.category === f.category) && (!f.level || f.level === 'all' || a.level === 'all' || a.level === f.level))
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .map((a) => ({ ...a, creator: author(a.creator_id) }));
    },
    async getActivity(aid) {
      await tick();
      const a = s.activities.find((x) => x.id === aid && visibleAct(x));
      return a ? { ...a, creator: author(a.creator_id) } : null;
    },
    async myMembership(aid) {
      const m = s.members.find((x) => x.activity_id === aid && x.user_id === sess.me);
      if (!m) return null;
      const rank = m.state === 'waitlist'
        ? s.members.filter((x) => x.activity_id === aid && x.state === 'waitlist').sort((x, y) => x.joined_at.localeCompare(y.joined_at)).findIndex((x) => x.user_id === sess.me) + 1
        : null;
      return { state: m.state, rank };
    },
    async participants(aid) {
      if (!going(aid, sess.me) && !isMod()) return [];
      return s.members.filter((m) => m.activity_id === aid && m.state === 'going').map((m) => ({ user_id: m.user_id, pseudo: author(m.user_id)?.pseudo ?? '', state: m.state, joined_at: m.joined_at }));
    },
    async activityLink(aid) { return going(aid, sess.me) || isMod() ? s.links.get(aid) ?? null : null; },
    async activityHasLink(aid) { return s.links.has(aid); },
    async createActivity(n: NewActivity) {
      await tick(); maybeFail();
      const p = canPublish();
      const active = s.activities.filter((a) => a.creator_id === p.id && a.status === 'active' && new Date(a.ends_at) > s.now()).length;
      if (active >= limit(p, 'max_active_activities')) throw new ApiError('activity_limit');
      if (new Date(n.starts_at).getTime() < s.now().getTime() - 5 * 60_000) throw new ApiError('starts_in_past');
      if (!s.categories.some((c) => c.id === n.category && c.active)) throw new ApiError('unknown');
      if (n.lieu_id && !s.lieux.some((l) => l.id === n.lieu_id && l.statut === 'publie')) throw new ApiError('lieu_not_published');
      const aid = id('a');
      const ends = n.ends_at ?? new Date(new Date(n.starts_at).getTime() + (s.settings.default_duration_hours ?? 4) * 3600_000).toISOString();
      s.activities.push({
        id: aid, creator_id: p.id, creator: null, title: n.title.trim(), category: n.category, zone_id: n.zone_id, place: n.place.trim(),
        starts_at: n.starts_at, ends_at: ends, capacity: n.capacity, level: n.level, description: n.description, visitors_allowed: n.visitors_allowed,
        lang: n.lang, status: 'active', cancel_reason: null, going_count: 0, waitlist_count: 0, hidden: false, created_at: nowIso(),
        lieu_id: n.lieu_id ?? null
      });
      if (n.external_url) s.links.set(aid, n.external_url);
      s.members.push({ activity_id: aid, user_id: p.id, state: 'going', joined_at: nowIso() });
      system(aid, 'opened', null);
      refresh(aid);
      return aid;
    },
    async cancelActivity(aid, reason) {
      canWrite();
      const a = s.activities.find((x) => x.id === aid);
      if (!a || a.creator_id !== sess.me) throw new ApiError('not_allowed');
      a.status = 'cancelled'; a.cancel_reason = reason;
      for (const m of s.members) if (m.activity_id === aid && (m.state === 'going' || m.state === 'waitlist') && m.user_id !== a.creator_id) notify(m.user_id, 'cancelled', aid, a.title);
      system(aid, 'cancelled', sess.me);
    },
    async joinActivity(aid) {
      await tick(); maybeFail();
      const p = canWrite();
      const a = s.activities.find((x) => x.id === aid);
      if (!a) throw new ApiError('not_found');
      if (a.status !== 'active') throw new ApiError('activity_cancelled');
      if (new Date(a.ends_at) <= s.now()) throw new ApiError('activity_ended');
      if (p.status === 'visitor' && !a.visitors_allowed) throw new ApiError('seasonal_only');
      const ex = s.members.find((m) => m.activity_id === aid && m.user_id === p.id);
      if (ex && (ex.state === 'going' || ex.state === 'waitlist')) return ex.state;
      if (ex?.state === 'removed') throw new ApiError('removed');
      const g = s.members.filter((m) => m.activity_id === aid && m.state === 'going').length;
      const state = a.capacity === null || g < a.capacity ? 'going' : 'waitlist';
      if (ex) { ex.state = state; ex.joined_at = nowIso(); } else s.members.push({ activity_id: aid, user_id: p.id, state, joined_at: nowIso() });
      if (state === 'going') system(aid, 'joined', p.id);
      refresh(aid);
      return state;
    },
    async leaveActivity(aid) {
      const a = s.activities.find((x) => x.id === aid);
      if (a?.creator_id === sess.me) throw new ApiError('organizer_cannot_leave');
      const m = s.members.find((x) => x.activity_id === aid && x.user_id === sess.me);
      if (m) m.state = 'left';
      promote(aid);
    },
    async removeMember(aid, uid) {
      const a = s.activities.find((x) => x.id === aid);
      if (!a || !(a.creator_id === sess.me || isMod())) throw new ApiError('not_allowed');
      const m = s.members.find((x) => x.activity_id === aid && x.user_id === uid);
      if (m) m.state = 'removed';
      promote(aid);
    },
    async upcomingByZone() {
      const out: Partial<Record<ZoneId, number>> = {};
      for (const a of s.activities) if (a.status === 'active' && !a.hidden && new Date(a.ends_at) > s.now()) out[a.zone_id] = (out[a.zone_id] ?? 0) + 1;
      return out;
    },
    async myActivities() {
      const mine = s.members.filter((m) => m.user_id === sess.me && (m.state === 'going' || m.state === 'waitlist'));
      const since = s.now().getTime() - 7 * 86400_000;
      return mine
        .map((m) => ({ m, a: s.activities.find((x) => x.id === m.activity_id) }))
        .filter((x): x is { m: Member; a: Activity } => !!x.a && new Date(x.a.ends_at).getTime() > since)
        .sort((x, y) => x.a.starts_at.localeCompare(y.a.starts_at))
        .map(({ m, a }) => ({ ...a, creator: author(a.creator_id), my_state: m.state }));
    },

    async chatMessages(aid) {
      await tick();
      const a = s.activities.find((x) => x.id === aid);
      if (!a || !(going(aid, sess.me) || isMod())) return [];
      if (s.now().getTime() > new Date(a.ends_at).getTime() + (s.settings.chat_read_days ?? 7) * 86400_000) return [];
      return s.messages.filter((m) => m.activity_id === aid).map((m) => ({ ...m, author: m.author_id ? author(m.author_id)?.pseudo ?? null : null, body: m.hidden ? null : m.body }));
    },
    async sendMessage(aid, body, lang) {
      await tick(); maybeFail();
      const p = canWrite();
      const a = s.activities.find((x) => x.id === aid);
      if (!a || !going(aid, p.id)) throw new ApiError('not_allowed');
      if (a.status !== 'active' || s.now().getTime() > new Date(a.ends_at).getTime() + (s.settings.chat_write_hours ?? 12) * 3600_000) throw new ApiError('not_allowed');
      const recent = s.messages.filter((m) => m.author_id === p.id && s.now().getTime() - new Date(m.created_at).getTime() < 60_000).length;
      if (recent >= limit(p, 'chat_per_minute')) throw new ApiError('chat_rate_limit');
      s.messages.push({ id: id('m'), activity_id: aid, author_id: p.id, author: null, kind: 'user', body, system_key: null, system_pseudo: null, lang, hidden: false, created_at: nowIso() });
      for (const m of s.members) if (m.activity_id === aid && m.state === 'going' && m.user_id !== p.id) notify(m.user_id, 'chat', aid, a.title);
      emitChat(aid);
    },
    subscribeChat(aid, cb) {
      const set = chatListeners.get(aid) ?? new Set();
      set.add(cb); chatListeners.set(aid, set);
      return () => set.delete(cb);
    },
    async markRead(aid) {
      if (!sess.me) return;
      s.reads.set(`${aid}:${sess.me}`, nowIso());
      for (const n of s.notifs) if (n.user === sess.me && n.kind === 'chat' && n.ref_id === aid && !n.read_at) n.read_at = nowIso();
    },
    async myUnread() {
      const out: Record<string, number> = {};
      for (const m of s.members.filter((x) => x.user_id === sess.me && x.state === 'going')) {
        const since = s.reads.get(`${m.activity_id}:${sess.me}`) ?? m.joined_at;
        const n = s.messages.filter((x) => x.activity_id === m.activity_id && x.kind === 'user' && x.author_id !== sess.me && x.created_at > since).length;
        if (n) out[m.activity_id] = n;
      }
      return out;
    },

    async listQuestions(f) {
      await tick(); maybeFail();
      return s.questions
        .filter((q) => !q.hidden || isMod())
        .filter((q) => (f.tab === 'unanswered' ? q.answer_count === 0 && q.status === 'open' : f.tab === 'resolved' ? q.status === 'resolved' : true))
        .filter((q) => (!f.category || q.category === f.category) && (!f.lang || q.lang === f.lang) && (!f.zone || q.zone_id === f.zone))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((q) => ({ ...q, author: author(q.author_id) }));
    },
    async searchQuestions(text) {
      const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
      return s.questions.filter((q) => !q.hidden && words.every((w) => `${q.title} ${q.detail ?? ''}`.toLowerCase().includes(w))).map((q) => ({ ...q, author: author(q.author_id) }));
    },
    async similarQuestions(text) {
      const words = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 3);
      if (!words.length) return [];
      return s.questions
        .filter((q) => !q.hidden)
        .map((q) => ({ q, n: words.filter((w) => q.title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(w.replace(/s$/, ''))).length }))
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3)
        .map(({ q }) => ({ id: q.id, title: q.title, status: q.status, answer_count: q.answer_count }));
    },
    async getQuestion(qid) { const q = s.questions.find((x) => x.id === qid && (!x.hidden || isMod())); return q ? { ...q, author: author(q.author_id) } : null; },
    async answers(qid) {
      return s.answers.filter((a) => a.question_id === qid).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((a) => ({
        ...a, author: author(a.author_id), body: a.hidden ? null : a.body,
        comments: a.comments.map((c) => ({ ...c, body: c.hidden ? null : c.body }))
      }));
    },
    async myVotes(qid) { return s.answers.filter((a) => a.question_id === qid && s.votes.has(`${a.id}:${sess.me}`)).map((a) => a.id); },
    async askQuestion(q) {
      await tick(); maybeFail();
      const p = canPublish();
      const today = s.questions.filter((x) => x.author_id === p.id && new Date(x.created_at).getTime() >= dayStart()).length;
      if (today >= limit(p, 'questions_per_day')) throw new ApiError('question_limit');
      const qid = id('q');
      s.questions.push({ id: qid, author_id: p.id, author: null, ...q, status: 'open', chosen_answer_id: null, answer_count: 0, hidden: false, created_at: nowIso() });
      s.subs.push({ user: p.id, kind: 'question', target: qid });
      return qid;
    },
    async answerQuestion(qid, body, lang) {
      await tick(); maybeFail();
      const p = canPublish();
      const today = s.answers.filter((x) => x.author_id === p.id && new Date(x.created_at).getTime() >= dayStart()).length;
      if (today >= limit(p, 'answers_per_day')) throw new ApiError('answer_limit');
      s.answers.push({ id: id('r'), question_id: qid, author_id: p.id, author: null, body, lang, useful_count: 0, hidden: false, hidden_reason: null, created_at: nowIso(), comments: [] });
      const q = s.questions.find((x) => x.id === qid);
      if (q) {
        q.answer_count += 1;
        const to = new Set([q.author_id, ...s.subs.filter((x) => x.kind === 'question' && x.target === qid).map((x) => x.user)]);
        to.delete(p.id);
        to.forEach((u) => notify(u, 'answer', qid, q.title));
      }
    },
    async commentAnswer(aid, body) {
      const p = canPublish();
      const a = s.answers.find((x) => x.id === aid);
      a?.comments.push({ id: id('c'), answer_id: aid, author: author(p.id), body, hidden: false, created_at: nowIso() } as Comment);
    },
    async vote(aid, on) {
      const p = canWrite();
      const a = s.answers.find((x) => x.id === aid);
      if (!a || a.author_id === p.id) throw new ApiError('not_allowed');
      const k = `${aid}:${p.id}`;
      if (on && !s.votes.has(k)) { s.votes.add(k); a.useful_count += 1; }
      if (!on && s.votes.has(k)) { s.votes.delete(k); a.useful_count -= 1; }
    },
    async resolveQuestion(qid, aid) {
      canWrite();
      const q = s.questions.find((x) => x.id === qid);
      if (!q || q.author_id !== sess.me) throw new ApiError('not_allowed');
      q.status = aid ? 'resolved' : 'open'; q.chosen_answer_id = aid;
    },
    async subscriptions() { return s.subs.filter((x) => x.user === sess.me).map(({ kind, target }) => ({ kind, target })); },
    async follow(kind, target, on) {
      canWrite();
      s.subs = s.subs.filter((x) => !(x.user === sess.me && x.kind === kind && x.target === target));
      if (on && sess.me) s.subs.push({ user: sess.me, kind, target });
    },

    async faq() { return s.faq.filter((f) => f.pinned || isMod()).sort((a, b) => a.sort - b.sort); },
    async saveFaq(item) {
      if (!isAdmin()) throw new ApiError('not_allowed');
      if (item.id) { const f = s.faq.find((x) => x.id === item.id); if (f) Object.assign(f, item, { updated_at: nowIso() }); }
      else s.faq.push({ ...item, id: id('f'), updated_at: nowIso() } as FaqItem);
    },
    async deleteFaq(fid) { if (!isAdmin()) throw new ApiError('not_allowed'); s.faq = s.faq.filter((f) => f.id !== fid); },

    async report(type, tid, reason) {
      const p = me(); if (!p || p.banned_at) throw new ApiError('not_allowed');
      if (!s.reports.some((r) => r.reporter === p.id && r.type === type && r.id === tid)) s.reports.push({ reporter: p.id, type, id: tid, reason, open: true, at: nowIso() });
      const n = new Set(s.reports.filter((r) => r.open && r.type === type && r.id === tid).map((r) => r.reporter)).size;
      if (n >= (s.settings.reports_auto_hide ?? 3)) hide(type, tid, true, 'reports');
    },
    async moderationQueue() {
      if (!isMod()) throw new ApiError('not_allowed');
      const groups = new Map<string, Report[]>();
      for (const r of s.reports.filter((x) => x.open)) groups.set(`${r.type}:${r.id}`, [...(groups.get(`${r.type}:${r.id}`) ?? []), r]);
      return [...groups.values()].map((rs): QueueItem => {
        const r0 = rs[0] as Report;
        const t = r0.type;
        const src = t === 'activity' ? s.activities.find((x) => x.id === r0.id) : t === 'question' ? s.questions.find((x) => x.id === r0.id) : t === 'answer' ? s.answers.find((x) => x.id === r0.id) : t === 'message' ? s.messages.find((x) => x.id === r0.id) : null;
        const aid = src && ('creator_id' in src ? src.creator_id : 'author_id' in src ? src.author_id : null);
        const excerpt = !src ? null : 'title' in src && 'place' in src ? `${src.title} · ${src.place}` : 'title' in src ? src.title : 'body' in src ? src.body : null;
        const ctx = t === 'message' ? s.activities.find((x) => x.id === (src as ChatMessage | undefined)?.activity_id)?.title ?? null : t === 'answer' ? s.questions.find((x) => x.id === (src as Answer | undefined)?.question_id)?.title ?? null : t === 'activity' ? (src as Activity | undefined)?.category ?? null : null;
        return { target_type: t, target_id: r0.id, reports: rs.length, reasons: [...new Set(rs.map((x) => x.reason))] as never, excerpt, author_id: aid ?? null, author: author(aid ?? null)?.pseudo ?? null, context: ctx, hidden: !!src && 'hidden' in src && src.hidden, first_at: r0.at };
      }).sort((a, b) => b.reports - a.reports);
    },
    async moderate(type, tid, action) {
      if (!isMod()) throw new ApiError('not_allowed');
      if (action === 'hide') hide(type, tid, true, 'moderation');
      if (action === 'unhide') hide(type, tid, false, null);
      if (action === 'delete') {
        if (type === 'activity') s.activities = s.activities.filter((x) => x.id !== tid);
        if (type === 'question') s.questions = s.questions.filter((x) => x.id !== tid);
        if (type === 'message') s.messages = s.messages.filter((x) => x.id !== tid);
        if (type === 'answer') s.answers = s.answers.filter((x) => x.id !== tid);
      }
      for (const r of s.reports) if (r.type === type && r.id === tid) r.open = false;
    },
    async dismissReports(type, tid) { if (!isMod()) throw new ApiError('not_allowed'); for (const r of s.reports) if (r.type === type && r.id === tid) r.open = false; },
    async ban(uid) { if (!isAdmin()) throw new ApiError('not_allowed'); const p = s.profiles.find((x) => x.id === uid); if (p) p.banned_at = nowIso(); },
    async unban(uid) { if (!isAdmin()) throw new ApiError('not_allowed'); const p = s.profiles.find((x) => x.id === uid); if (p) p.banned_at = null; },
    async bannedUsers(): Promise<BannedUser[]> {
      if (!isMod()) throw new ApiError('not_allowed');
      return s.profiles.filter((p) => p.banned_at).map((p) => ({ id: p.id, pseudo: p.pseudo, banned_at: p.banned_at as string, ban_reason: null }));
    },
    async myAvailability() {
      return { days: s.avail.filter((a) => a.user === sess.me).map((a) => a.day).sort(), visible: !!sess.me && s.availVisible.has(sess.me) };
    },
    async setAvailabilityDay(day, on) {
      const p = canWrite();
      s.avail = s.avail.filter((a) => !(a.user === p.id && a.day === day));
      if (on) s.avail.push({ user: p.id, day });
    },
    async setAvailabilityVisible(on) {
      const p = canWrite();
      if (on) s.availVisible.add(p.id); else s.availVisible.delete(p.id);
    },
    async freeOn(day, zone, level) {
      if (!sess.me) return [];
      return s.avail
        .filter((a) => a.day === day && s.availVisible.has(a.user))
        .map((a) => s.profiles.find((p) => p.id === a.user))
        .filter((p): p is Profile => !!p && !p.banned_at && (!zone || p.zone_id === zone) && (!level || p.level === level || p.level === 'all'))
        .map((p) => ({ user_id: p.id, pseudo: p.pseudo, zone_id: p.zone_id, level: p.level }));
    },
    async suggestions() {
      const me = s.profiles.find((p) => p.id === sess.me);
      if (!me) return [];
      const today = localDay(s.now());
      const out: Array<{ day: string; n: number }> = [];
      for (let i = 0; i < 7; i++) {
        const day = addDays(today, i);
        const n = new Set(s.avail.filter((a) => a.day === day && a.user !== me.id && s.availVisible.has(a.user))
          .filter((a) => { const p = s.profiles.find((x) => x.id === a.user); return !!p && !p.banned_at && (!me.level || me.level === 'all' || p.level === me.level || p.level === 'all'); })
          .map((a) => a.user)).size;
        if (n >= 2) out.push({ day, n });
      }
      return out;
    },
    async lieux() {
      await tick(); maybeFail();
      return s.lieux.filter((l) => l.statut === 'publie').sort((a, b) => a.nom.localeCompare(b.nom)).map((l) => ({ ...l }));
    },
    async lieu(lid) {
      const l = s.lieux.find((x) => x.id === lid && (x.statut === 'publie' || x.propose_par === sess.me || isMod()));
      return l ? { ...l } : null;
    },
    async proposerLieu(n) {
      await tick(); maybeFail();
      const admin = isAdmin();
      const p = admin ? me() : canPublish();
      if (!p) throw new ApiError('not_allowed');
      const today = s.lieux.filter((l) => l.propose_par === p.id && new Date(l.created_at).getTime() >= dayStart()).length;
      if (!admin && today >= (s.settings.lieux_per_day ?? 3)) throw new ApiError('lieu_limit');
      if (s.lieux.some((l) => l.zone_id === n.zone_id && l.nom.toLowerCase() === n.nom.toLowerCase())) throw new ApiError('duplicate');
      const lid = id('l');
      s.lieux.push({ ...n, id: lid, statut: 'propose', tarif_saisonnier: false, detail_tarif: null, propose_par: p.id, created_at: nowIso() });
      return lid;
    },
    async lieuxAdmin() {
      if (!isMod()) throw new ApiError('not_allowed');
      return s.lieux.map((l) => ({ ...l }));
    },
    async saveLieu(lid, patch) {
      if (!isAdmin()) throw new ApiError('not_allowed');
      const l = s.lieux.find((x) => x.id === lid);
      if (l) Object.assign(l, patch);
      unlink();
    },
    async deleteLieu(lid) {
      if (!isAdmin()) throw new ApiError('not_allowed');
      s.lieux = s.lieux.filter((x) => x.id !== lid);
      unlink();
    },
    async idees() {
      await tick(); maybeFail();
      return s.idees.filter((i) => i.actif).map(({ actif: _a, ...i }) => ({ ...i })).sort((a, b) => a.titre.localeCompare(b.titre, 'fr'));
    },
    async activitiesAtLieu(lid) {
      await tick();
      return s.activities
        .filter((a) => a.lieu_id === lid && a.status === 'active' && visibleAct(a) && new Date(a.ends_at) > s.now())
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 3)
        .map((a) => ({ ...a, creator: author(a.creator_id) }));
    },
    async passkeys() {
      return s.passkeys.filter((k) => k.user === sess.me).map(({ user: _u, ...k }) => ({ ...k }));
    },
    async registerPasskey(label) {
      if (!sess.me) throw new ApiError('auth_required');
      s.passkeys.push({ id: id('k'), user: sess.me, label, created_at: nowIso(), last_used_at: null });
      s.deviceKey = sess.me;
    },
    async loginWithPasskey() {
      const k = s.passkeys.find((x) => x.user === s.deviceKey);
      const p = k && s.profiles.find((x) => x.id === k.user);
      if (!k || !p || p.banned_at) return { result: 'invalid' };
      k.last_used_at = nowIso();
      sess.me = p.id;
      listeners.forEach((cb) => cb(sess.me));
      return { result: 'ok' };
    },
    async deletePasskey(kid) { s.passkeys = s.passkeys.filter((k) => !(k.id === kid && k.user === sess.me)); },
    async categories() {
      return s.categories.filter((c) => c.active || isMod()).sort((a, b) => a.sort - b.sort).map((c) => ({ ...c }));
    },
    async saveCategory(c, isNew) {
      if (!isAdmin()) throw new ApiError('not_allowed');
      const ex = s.categories.find((x) => x.id === c.id);
      if (isNew) { if (ex) throw new ApiError('unknown'); s.categories.push({ ...c, builtin: false }); }
      else if (ex) Object.assign(ex, { name_fr: c.name_fr, name_en: c.name_en, icon: c.icon, sort: c.sort, active: c.active });
    },
    async notifications() {
      return s.notifs.filter((n) => n.user === sess.me).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(({ user: _u, ...n }) => ({ ...n }));
    },
    async markNotificationsRead(kind, ref) {
      for (const n of s.notifs) if (n.user === sess.me && !n.read_at && (!kind || n.kind === kind) && (!ref || n.ref_id === ref)) n.read_at = nowIso();
    },
    async savePush(endpoint) { if (!sess.me) throw new ApiError('auth_required'); s.push.add(`${sess.me}:${endpoint}`); },
    async deletePush(endpoint) { s.push.delete(`${sess.me}:${endpoint}`); },
    async hasPush() { return [...s.push].some((k) => k.startsWith(`${sess.me}:`)); }
  };
  return api;
}
