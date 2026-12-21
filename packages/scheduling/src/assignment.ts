import type { ArticleSummary, LocalDate, Slot, Uuid } from '@curio/types';
import { SLOTS } from '@curio/types';
import { addDays } from './timezone';

/**
 * The daily assignment engine.
 *
 * Picks exactly one morning and one evening article per local day, randomly
 * across domains. Randomness is *seeded* by (user, date) so that the same
 * user gets the same picks for the same day on every device — which makes
 * assignment idempotent even when computed offline.
 *
 * There is deliberately no preference model: domain weights only push away
 * from domains seen recently, to keep the mix varied.
 */

export interface AssignmentRecord {
  articleId: Uuid;
  localDate: LocalDate;
  slot: Slot;
}

export interface AssignmentInput {
  userId: string;
  localDate: LocalDate;
  catalog: readonly Pick<ArticleSummary, 'id' | 'domain' | 'editorialStatus'>[];
  /** Every assignment this user has ever received (any device). */
  history: readonly AssignmentRecord[];
  /** Articles the user has completed (including ones read outside the schedule). */
  completed: ReadonlySet<Uuid>;
  /** Days of history considered "recent" for domain variety. */
  recentWindowDays?: number;
}

export interface Assignment extends AssignmentRecord {
  /** True when the library was exhausted and an old article was resurfaced. */
  isRerun: boolean;
}

// ── Seeded randomness ───────────────────────────────────────────────────────

/** cyrb53 string hash → 53-bit integer. */
export function hashString(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** mulberry32 PRNG returning floats in [0, 1). */
export function seededRandom(seed: string): () => number {
  let a = hashString(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rand: () => number): T {
  const weights = items.map(weight);
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]!;
    if (r < 0) return items[i]!;
  }
  return items[items.length - 1]!;
}

// ── Engine ──────────────────────────────────────────────────────────────────

export class EmptyCatalogError extends Error {
  constructor() {
    super('No approved articles are available to assign');
  }
}

/**
 * Return the two assignments for `localDate`. Existing assignments for that
 * date are returned unchanged (idempotency); only missing slots are filled.
 */
export function assignDay(input: AssignmentInput): Assignment[] {
  const { userId, localDate, history, completed } = input;
  const windowDays = input.recentWindowDays ?? 7;
  const approved = input.catalog.filter((a) => a.editorialStatus === 'approved');
  if (approved.length === 0) throw new EmptyCatalogError();
  const byId = new Map(approved.map((a) => [a.id, a]));

  const existing = history.filter((h) => h.localDate === localDate);
  const result: Assignment[] = [];
  const usedToday = new Set<Uuid>();
  const domainsToday = new Set<string>();
  for (const slot of SLOTS) {
    const e = existing.find((h) => h.slot === slot);
    if (e) {
      result.push({ ...e, isRerun: false });
      usedToday.add(e.articleId);
      const d = byId.get(e.articleId)?.domain;
      if (d) domainsToday.add(d);
    }
  }
  if (result.length === SLOTS.length) return sortBySlot(result);

  const everAssigned = new Set(history.map((h) => h.articleId));
  const windowStart = addDays(localDate, -windowDays);
  const recentDomainCounts = new Map<string, number>();
  for (const h of history) {
    if (h.localDate >= windowStart && h.localDate < localDate) {
      const d = byId.get(h.articleId)?.domain;
      if (d) recentDomainCounts.set(d, (recentDomainCounts.get(d) ?? 0) + 1);
    }
  }

  const rand = seededRandom(`${userId}|${localDate}`);

  for (const slot of SLOTS) {
    if (result.some((r) => r.slot === slot)) continue;

    const fresh = approved.filter(
      (a) => !everAssigned.has(a.id) && !completed.has(a.id) && !usedToday.has(a.id),
    );
    let pool = fresh;
    let isRerun = false;
    if (pool.length === 0) {
      // Library exhausted: resurface the articles assigned longest ago,
      // never repeating anything from the recent window or today.
      // Shrink the no-repeat window for very small libraries so it stays satisfiable.
      const rerunWindow = Math.min(windowDays, Math.max(0, Math.floor((approved.length - 2) / 2)));
      pool = rerunPool(approved, history, usedToday, addDays(localDate, -rerunWindow), localDate);
      isRerun = true;
    }
    if (pool.length === 0) pool = approved.filter((a) => !usedToday.has(a.id));
    if (pool.length === 0) break; // catalog of one article: can only fill one slot

    // 1) choose a domain, preferring one not already used today and rarely seen recently
    const domains = [...new Set(pool.map((a) => a.domain))].sort();
    const notToday = domains.filter((d) => !domainsToday.has(d));
    const domainChoices = notToday.length > 0 ? notToday : domains;
    const domain = weightedPick(
      domainChoices,
      (d) => 1 / (1 + (recentDomainCounts.get(d) ?? 0)),
      rand,
    );

    // 2) choose an article uniformly within that domain (sorted for determinism)
    const inDomain = pool
      .filter((a) => a.domain === domain)
      .sort((a, b) => a.id.localeCompare(b.id));
    const pick = inDomain[Math.floor(rand() * inDomain.length)]!;

    result.push({ articleId: pick.id, localDate, slot, isRerun });
    usedToday.add(pick.id);
    domainsToday.add(pick.domain);
  }
  return sortBySlot(result);
}

function rerunPool<T extends { id: Uuid }>(
  approved: readonly T[],
  history: readonly AssignmentRecord[],
  usedToday: ReadonlySet<Uuid>,
  windowStart: LocalDate,
  localDate: LocalDate,
): T[] {
  const lastAssigned = new Map<Uuid, LocalDate>();
  for (const h of history) {
    const prev = lastAssigned.get(h.articleId);
    if (!prev || h.localDate > prev) lastAssigned.set(h.articleId, h.localDate);
  }
  const candidates = approved.filter((a) => {
    if (usedToday.has(a.id)) return false;
    const last = lastAssigned.get(a.id);
    return !last || last < windowStart || last > localDate;
  });
  if (candidates.length === 0) return [];
  // Oldest quartile only, so reruns cycle the whole library rather than a few favourites.
  const sorted = [...candidates].sort((a, b) =>
    (lastAssigned.get(a.id) ?? '').localeCompare(lastAssigned.get(b.id) ?? ''),
  );
  return sorted.slice(0, Math.max(2, Math.ceil(sorted.length / 4)));
}

function sortBySlot(a: Assignment[]): Assignment[] {
  return a.sort((x, y) => SLOTS.indexOf(x.slot) - SLOTS.indexOf(y.slot));
}
