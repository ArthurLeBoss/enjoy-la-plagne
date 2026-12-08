import type {
  Activity, ActivityFilter, Answer, BannedUser, ChatMessage, FaqItem, Lang, Membership, NewActivity, NewProfile,
  Participant, Profile, Question, QuestionFilter, QueueItem, RecoverResult, ReportTarget, Settings, SimilarQuestion, Subscription,
  AppNotification, NotificationKind, CategoryRow, MyAvailability, FreePerson, Suggestion, Passkey, Idee, Lieu, NewLieu, LieuPatch
} from './types';
import type { ReportReason, ZoneId } from '../domain/catalog';

/** Codes d'erreur métier renvoyés par la base (raise exception '<code>'). */
export type ErrorCode =
  | 'activity_limit' | 'question_limit' | 'answer_limit' | 'chat_rate_limit'
  | 'starts_in_past' | 'starts_too_far' | 'seasonal_only' | 'activity_cancelled' | 'activity_ended' | 'removed'
  | 'organizer_cannot_leave' | 'stay_too_long' | 'stay_in_past' | 'pseudo_taken' | 'not_allowed' | 'auth_required'
  | 'not_found' | 'captcha' | 'network' | 'lieu_limit' | 'duplicate' | 'lieu_not_published' | 'unknown';

const KNOWN: ErrorCode[] = [
  'activity_limit', 'question_limit', 'answer_limit', 'chat_rate_limit', 'starts_in_past', 'starts_too_far', 'seasonal_only',
  'activity_cancelled', 'activity_ended', 'removed', 'organizer_cannot_leave', 'stay_too_long', 'stay_in_past', 'not_allowed',
  'auth_required', 'not_found', 'lieu_limit', 'lieu_not_published'
];

export class ApiError extends Error {
  constructor(public code: ErrorCode, message?: string) {
    super(message ?? code);
  }
}

/** Traduit une erreur Postgres / PostgREST / réseau en code métier. */
export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  const err = (e ?? {}) as { message?: string; code?: string; details?: string };
  const msg = err.message ?? String(e);
  if (err.code === '23505' && /pseudo/.test(msg + (err.details ?? ''))) return new ApiError('pseudo_taken', msg);
  if (err.code === '23505') return new ApiError('duplicate', msg);
  const hit = KNOWN.find((k) => msg === k || msg.includes(k));
  if (hit) return new ApiError(hit, msg);
  if (err.code === '42501' || /row-level security|permission denied/.test(msg)) return new ApiError('not_allowed', msg);
  if (/captcha/i.test(msg)) return new ApiError('captcha', msg);
  if (/fetch|network|Failed to fetch|NetworkError|Load failed/i.test(msg)) return new ApiError('network', msg);
  return new ApiError('unknown', msg);
}

export type Unsubscribe = () => void;

export interface Api {
  readonly kind: 'supabase' | 'fake';
  // Session
  currentUserId(): Promise<string | null>;
  onAuthChange(cb: (userId: string | null) => void): Unsubscribe;
  signUpAnonymously(captchaToken: string | null): Promise<string>;
  signOut(): Promise<void>;
  // Compte
  settings(): Promise<Settings>;
  myProfile(): Promise<Profile | null>;
  pseudoAvailable(pseudo: string): Promise<boolean>;
  pseudoSuggestions(pseudo: string): Promise<string[]>;
  createProfile(p: NewProfile): Promise<void>;
  updateProfile(patch: Partial<Pick<Profile, 'zone_id' | 'level' | 'lang'>>): Promise<void>;
  regenerateRecoveryCode(): Promise<string>;
  recover(pseudo: string, code: string): Promise<RecoverResult>;
  deleteAccount(): Promise<void>;
  touch(): Promise<void>;
  // Activités
  listActivities(f: ActivityFilter): Promise<Activity[]>;
  getActivity(id: string): Promise<Activity | null>;
  myMembership(id: string): Promise<Membership | null>;
  participants(id: string): Promise<Participant[]>;
  activityLink(id: string): Promise<string | null>;
  activityHasLink(id: string): Promise<boolean>;
  createActivity(a: NewActivity): Promise<string>;
  cancelActivity(id: string, reason: string | null): Promise<void>;
  joinActivity(id: string): Promise<'going' | 'waitlist'>;
  leaveActivity(id: string): Promise<void>;
  removeMember(id: string, userId: string): Promise<void>;
  upcomingByZone(): Promise<Partial<Record<ZoneId, number>>>;
  myActivities(): Promise<Array<Activity & { my_state: Membership['state'] }>>;
  // Chat
  chatMessages(activityId: string): Promise<ChatMessage[]>;
  sendMessage(activityId: string, body: string, lang: Lang): Promise<void>;
  subscribeChat(activityId: string, onChange: () => void): Unsubscribe;
  markRead(activityId: string): Promise<void>;
  myUnread(): Promise<Record<string, number>>;
  // Questions
  listQuestions(f: QuestionFilter): Promise<Question[]>;
  searchQuestions(q: string): Promise<Question[]>;
  similarQuestions(text: string): Promise<SimilarQuestion[]>;
  getQuestion(id: string): Promise<Question | null>;
  answers(questionId: string): Promise<Answer[]>;
  myVotes(questionId: string): Promise<string[]>;
  askQuestion(q: Pick<Question, 'title' | 'detail' | 'category' | 'zone_id' | 'lang'>): Promise<string>;
  answerQuestion(questionId: string, body: string, lang: Lang): Promise<void>;
  commentAnswer(answerId: string, body: string): Promise<void>;
  vote(answerId: string, on: boolean): Promise<void>;
  resolveQuestion(questionId: string, answerId: string | null): Promise<void>;
  subscriptions(): Promise<Subscription[]>;
  follow(kind: Subscription['kind'], target: string, on: boolean): Promise<void>;
  // FAQ
  faq(): Promise<FaqItem[]>;
  saveFaq(item: Omit<FaqItem, 'id' | 'updated_at'> & { id?: string }): Promise<void>;
  deleteFaq(id: string): Promise<void>;
  // Modération
  report(type: ReportTarget, id: string, reason: ReportReason): Promise<void>;
  moderationQueue(): Promise<QueueItem[]>;
  moderate(type: ReportTarget, id: string, action: 'hide' | 'unhide' | 'delete'): Promise<void>;
  dismissReports(type: ReportTarget, id: string): Promise<void>;
  ban(userId: string, reason: string | null): Promise<void>;
  unban(userId: string): Promise<void>;
  bannedUsers(): Promise<BannedUser[]>;
  // Dispos et suggestions (V2)
  myAvailability(): Promise<MyAvailability>;
  setAvailabilityDay(day: string, on: boolean): Promise<void>;
  setAvailabilityVisible(on: boolean): Promise<void>;
  freeOn(day: string, zone: string | null, level: string | null): Promise<FreePerson[]>;
  suggestions(): Promise<Suggestion[]>;
  // Bons plans (lot 2) : lieux publiés pour tous, propositions des saisonniers, administration
  lieux(): Promise<Lieu[]>;
  /** Idées actives (lot 2, étape 3B). */
  idees(): Promise<Idee[]>;
  /** Les 3 prochaines activités liées à un lieu. */
  activitiesAtLieu(lieuId: string): Promise<Activity[]>;
  lieu(id: string): Promise<Lieu | null>;
  proposerLieu(l: NewLieu): Promise<string>;
  lieuxAdmin(): Promise<Lieu[]>;
  saveLieu(id: string, patch: LieuPatch): Promise<void>;
  deleteLieu(id: string): Promise<void>;
  // Passkeys (V2)
  passkeys(): Promise<Passkey[]>;
  registerPasskey(label: string | null): Promise<void>;
  loginWithPasskey(): Promise<RecoverResult>;
  deletePasskey(id: string): Promise<void>;
  // Catégories (V1.5, gérées par un admin)
  categories(): Promise<CategoryRow[]>;
  saveCategory(c: Omit<CategoryRow, 'builtin'>, isNew: boolean): Promise<void>;
  // Notifications (boîte dans l'app, repli si le push est refusé)
  notifications(): Promise<AppNotification[]>;
  markNotificationsRead(kind?: NotificationKind, refId?: string): Promise<void>;
  // Push
  savePush(endpoint: string, p256dh: string, auth: string): Promise<void>;
  deletePush(endpoint: string): Promise<void>;
  hasPush(): Promise<boolean>;
}
