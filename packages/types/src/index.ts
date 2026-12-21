/**
 * Shared Curio domain types. These mirror the Supabase schema in
 * `supabase/migrations` (snake_case columns are mapped to camelCase here).
 */

export type Uuid = string;
/** ISO-8601 timestamp in UTC, e.g. `2026-03-08T14:00:00.000Z`. */
export type IsoTimestamp = string;
/** Calendar date in the user's local timezone, `YYYY-MM-DD`. */
export type LocalDate = string;
/** Wall-clock time, `HH:MM` (24h). */
export type LocalTime = string;
/** IANA timezone identifier, e.g. `Asia/Karachi`. */
export type IanaTimeZone = string;

export const SLOTS = ['morning', 'evening'] as const;
export type Slot = (typeof SLOTS)[number];

export const EDITORIAL_STATUSES = ['draft', 'in_review', 'approved', 'retired'] as const;
export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export const DAILY_READING_STATUSES = [
  'scheduled',
  'delivered',
  'opened',
  'completed',
  'missed',
] as const;
export type DailyReadingStatus = (typeof DAILY_READING_STATUSES)[number];

export const SOURCE_TYPES = [
  'book',
  'article',
  'journal',
  'encyclopedia',
  'website',
  'primary',
  'report',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const PLATFORMS = ['web', 'desktop', 'ios', 'android'] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface Topic {
  id: Uuid;
  name: string;
  slug: string;
  parentTopicId: Uuid | null;
  description: string;
  visualTheme: string | null;
}

/** A directed "leads to" relationship between topics, used by the constellation. */
export interface TopicRelation {
  fromTopicId: Uuid;
  toTopicId: Uuid;
  label: string | null;
}

export interface ArticleSource {
  id?: Uuid;
  title: string;
  url: string | null;
  publisher: string | null;
  sourceType: SourceType;
  publicationDate: string | null;
}

// ── Structured article body ────────────────────────────────────────────────

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'em'; children: Inline[] }
  | { type: 'strong'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] };

export type Block =
  | { type: 'heading'; level: 2 | 3; text: string; id: string }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'pullquote'; children: Inline[]; attribution: string | null }
  | { type: 'image'; src: string; alt: string; caption: string | null }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'rule' };

export interface ArticleBody {
  blocks: Block[];
}

export interface Article {
  id: Uuid;
  slug: string;
  title: string;
  subtitle: string;
  /** Short teaser used in notifications and cards. */
  teaser: string;
  body: ArticleBody;
  heroImageUrl: string;
  heroImageAlt: string;
  heroImageCredit: string | null;
  topicId: Uuid;
  /** Top-level domain slug (denormalised for convenience). */
  domain: string;
  subtopic: string;
  estimatedReadMinutes: number;
  wordCount: number;
  editorialStatus: EditorialStatus;
  author: string;
  publishedAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  reflectionQuestion: string | null;
  sources: ArticleSource[];
  /** Topic slugs this article touches (domain → … → concept). */
  conceptPath: string[];
}

/** Lightweight article listing used for cards and the assignment engine. */
export type ArticleSummary = Pick<
  Article,
  | 'id'
  | 'slug'
  | 'title'
  | 'subtitle'
  | 'teaser'
  | 'heroImageUrl'
  | 'heroImageAlt'
  | 'topicId'
  | 'domain'
  | 'subtopic'
  | 'estimatedReadMinutes'
  | 'wordCount'
  | 'editorialStatus'
  | 'publishedAt'
>;

// ── User data ──────────────────────────────────────────────────────────────

export interface Profile {
  id: Uuid;
  displayName: string | null;
  timezone: IanaTimeZone;
  morningDeliveryTime: LocalTime;
  eveningDeliveryTime: LocalTime;
  desktopNotifications: boolean;
  popupDelivery: boolean;
  onboardedAt: IsoTimestamp | null;
  createdAt: IsoTimestamp;
}

export interface DailyReading {
  id: Uuid;
  userId: Uuid;
  articleId: Uuid;
  /** Local calendar date of the delivery in the user's timezone. */
  localDate: LocalDate;
  /** Canonical delivery instant (UTC). */
  scheduledFor: IsoTimestamp;
  slot: Slot;
  status: DailyReadingStatus;
}

export interface ReadingProgress {
  id: Uuid;
  userId: Uuid;
  articleId: Uuid;
  progressPercentage: number;
  completedAt: IsoTimestamp | null;
  readingDurationSeconds: number;
  updatedAt: IsoTimestamp;
}

export interface SavedArticle {
  id: Uuid;
  userId: Uuid;
  articleId: Uuid;
  savedAt: IsoTimestamp;
}

export interface Reflection {
  id: Uuid;
  userId: Uuid;
  articleId: Uuid;
  response: string;
  createdAt: IsoTimestamp;
}

export interface Device {
  id: Uuid;
  userId: Uuid;
  platform: Platform;
  pushToken: string | null;
  label: string | null;
  lastSeenAt: IsoTimestamp;
}

export const DEFAULT_MORNING_TIME: LocalTime = '09:00';
export const DEFAULT_EVENING_TIME: LocalTime = '19:00';

export interface DeliveryPreferences {
  timezone: IanaTimeZone;
  morningDeliveryTime: LocalTime;
  eveningDeliveryTime: LocalTime;
}
