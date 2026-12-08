import type { Level, QCategory, ReportReason, ZoneId } from '../domain/catalog';

/** Identifiant de catégorie : les cinq de la V1, ou une catégorie ajoutée par un admin (V1.5). */
export type CategoryId = string;

export type Lang = 'fr' | 'en';
export type Status = 'seasonal' | 'visitor';
export type Role = 'member' | 'moderator' | 'admin';

export type Profile = {
  id: string;
  pseudo: string;
  zone_id: ZoneId;
  status: Status;
  stay_from: string | null; // AAAA-MM-JJ
  stay_to: string | null;
  level: Level | null;
  lang: Lang;
  role: Role;
  banned_at: string | null;
  created_at: string;
};

export type NewProfile = {
  pseudo: string;
  zone_id: ZoneId;
  status: Status;
  stay_from: string | null;
  stay_to: string | null;
  lang: Lang;
};

export type Author = { id: string; pseudo: string; status: Status };

export type Activity = {
  id: string;
  creator_id: string;
  creator: Author | null;
  title: string;
  category: CategoryId;
  zone_id: ZoneId;
  place: string;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  level: Level;
  description: string | null;
  visitors_allowed: boolean;
  lang: Lang;
  status: 'active' | 'cancelled';
  cancel_reason: string | null;
  going_count: number;
  waitlist_count: number;
  hidden: boolean;
  created_at: string;
  /** Lot 2 : lieu publié lié (vide si aucun, ou si le lieu a été masqué ou supprimé). */
  lieu_id?: string | null;
};

export type NewActivity = {
  title: string;
  category: CategoryId;
  zone_id: ZoneId;
  place: string;
  starts_at: string; // ISO
  ends_at: string | null;
  capacity: number | null;
  level: Level;
  description: string | null;
  external_url: string | null;
  visitors_allowed: boolean;
  lang: Lang;
  lieu_id?: string | null;
};

export type MemberState = 'going' | 'waitlist' | 'left' | 'removed';
export type Membership = { state: MemberState; rank: number | null };
export type Participant = { user_id: string; pseudo: string; state: MemberState; joined_at: string };

export type ActivityFilter = {
  zone?: ZoneId | null;
  category?: CategoryId | null;
  level?: Level | null;
  /** 'today' | 'tomorrow' | 'week' | AAAA-MM-JJ */
  date?: string | null;
};

export type ChatMessage = {
  id: string;
  activity_id: string;
  author_id: string | null;
  author: string | null;
  kind: 'user' | 'system';
  body: string | null;
  system_key: 'opened' | 'joined' | 'cancelled' | null;
  system_pseudo: string | null;
  lang: Lang;
  hidden: boolean;
  created_at: string;
};

export type Question = {
  id: string;
  author_id: string;
  author: Author | null;
  title: string;
  detail: string | null;
  category: QCategory;
  zone_id: ZoneId | null;
  lang: Lang;
  status: 'open' | 'resolved';
  chosen_answer_id: string | null;
  answer_count: number;
  hidden: boolean;
  created_at: string;
};

export type QuestionTab = 'recent' | 'unanswered' | 'resolved';
export type QuestionFilter = { tab: QuestionTab; category?: QCategory | null; lang?: Lang | null; zone?: ZoneId | null };

export type Comment = { id: string; answer_id: string; author: Author | null; body: string | null; hidden: boolean; created_at: string };

export type Answer = {
  id: string;
  question_id: string;
  author_id: string;
  author: Author | null;
  body: string | null;
  lang: Lang;
  useful_count: number;
  hidden: boolean;
  hidden_reason: 'moderation' | 'reports' | null;
  created_at: string;
  comments: Comment[];
};

export type SimilarQuestion = { id: string; title: string; status: 'open' | 'resolved'; answer_count: number };

export type FaqItem = {
  id: string;
  category: QCategory;
  question: string;
  answer: string;
  lang: Lang;
  pinned: boolean;
  sort: number;
  updated_at: string;
};

export type Subscription = { kind: 'zone' | 'category' | 'question'; target: string };

export type ReportTarget = 'activity' | 'message' | 'question' | 'answer' | 'comment' | 'lieu';
export type QueueItem = {
  target_type: ReportTarget;
  target_id: string;
  reports: number;
  reasons: ReportReason[];
  excerpt: string | null;
  author_id: string | null;
  author: string | null;
  context: string | null;
  hidden: boolean;
  first_at: string;
};
export type BannedUser = { id: string; pseudo: string; banned_at: string; ban_reason: string | null };

export type RecoverResult = { result: 'ok' } | { result: 'invalid' } | { result: 'locked'; retryAfterSeconds: number };

export type Settings = Record<string, number>;

export type NotificationKind = 'chat' | 'answer' | 'cancelled' | 'changed' | 'promoted';
export type AppNotification = { id: string; kind: NotificationKind; ref_id: string; title: string; count: number; updated_at: string; read_at: string | null };

export type CategoryRow = { id: string; name_fr: string; name_en: string; icon: string | null; sort: number; active: boolean; builtin: boolean };

export type MyAvailability = { days: string[]; visible: boolean };
export type FreePerson = { user_id: string; pseudo: string; zone_id: string; level: string | null };
export type Suggestion = { day: string; n: number };

export type Passkey = { id: string; label: string | null; created_at: string; last_used_at: string | null };

// ---- Lot 2 · Bons plans
import type { Horaires } from '../lib/horaires';
export const LIEU_TYPES = ['bar', 'restaurant', 'magasin', 'location', 'service', 'point_de_vue', 'autre'] as const;
export type LieuType = (typeof LIEU_TYPES)[number];
export type LieuStatut = 'propose' | 'publie' | 'masque';
export type Lieu = {
  id: string;
  nom: string;
  type: LieuType;
  zone_id: ZoneId;
  latitude: number;
  longitude: number;
  description: string | null;
  lien: string | null;
  acces: string | null;
  horaires: Horaires | null;
  horaires_note: string | null;
  tarif_saisonnier: boolean;
  detail_tarif: string | null;
  statut: LieuStatut;
  propose_par: string | null;
  created_at: string;
};
export type NewLieu = Pick<Lieu, 'nom' | 'type' | 'zone_id' | 'latitude' | 'longitude' | 'description' | 'lien' | 'acces' | 'horaires' | 'horaires_note'>;
export type LieuPatch = Partial<Omit<Lieu, 'id' | 'created_at' | 'propose_par'>>;

// Lot 2 · idées d'activités (table `idees`, importées depuis idees.csv)
export const IDEE_CATEGORIES = ['ski', 'sport', 'bar', 'soiree', 'resto', 'balade', 'autre'] as const;
export type IdeeCategorie = (typeof IDEE_CATEGORIES)[number];
export type IdeeMoment = 'jour' | 'soir' | 'indifferent';
export type Idee = {
  id: string;
  titre: string;
  categorie: IdeeCategorie;
  type_lieu_suggere: LieuType | null;
  zone_id: string | null;
  moment: IdeeMoment;
  description: string;
  places_suggerees: number | null;
};
