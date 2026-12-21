import { describe, expect, it } from 'vitest';
import { addDays } from '../src/timezone';
import {
  assignDay,
  EmptyCatalogError,
  seededRandom,
  type AssignmentRecord,
} from '../src/assignment';

const domains = ['history', 'philosophy', 'physics-mathematics', 'linguistics', 'art-culture'];
const catalog: { id: string; domain: string; editorialStatus: 'approved' | 'draft' }[] = Array.from(
  { length: 50 },
  (_, i) => ({
    id: `a${String(i).padStart(2, '0')}`,
    domain: domains[i % domains.length]!,
    editorialStatus: 'approved',
  }),
);

function simulate(days: number, cat = catalog, userId = 'u1', completed = new Set<string>()) {
  const history: AssignmentRecord[] = [];
  let date = '2026-01-01';
  for (let i = 0; i < days; i++) {
    history.push(...assignDay({ userId, localDate: date, catalog: cat, history, completed }));
    date = addDays(date, 1);
  }
  return history;
}

describe('assignDay', () => {
  it('assigns exactly one morning and one evening lesson', () => {
    const a = assignDay({
      userId: 'u1',
      localDate: '2026-01-01',
      catalog,
      history: [],
      completed: new Set(),
    });
    expect(a.map((x) => x.slot)).toEqual(['morning', 'evening']);
    expect(a[0]!.articleId).not.toBe(a[1]!.articleId);
  });

  it('prefers different domains within the same day', () => {
    const h = simulate(20);
    const byDay = new Map<string, string[]>();
    const dom = new Map(catalog.map((c) => [c.id, c.domain]));
    for (const r of h)
      byDay.set(r.localDate, [...(byDay.get(r.localDate) ?? []), dom.get(r.articleId)!]);
    for (const ds of byDay.values()) expect(new Set(ds).size).toBe(2);
  });

  it('never assigns the same article twice while fresh articles remain', () => {
    const h = simulate(25); // 50 slots == whole catalog
    expect(new Set(h.map((r) => r.articleId)).size).toBe(50);
  });

  it('skips articles the user already completed', () => {
    const completed = new Set(['a00', 'a01', 'a02', 'a03', 'a04', 'a05']);
    const h = simulate(10, catalog, 'u1', completed);
    expect(h.some((r) => completed.has(r.articleId))).toBe(false);
  });

  it('only assigns approved articles', () => {
    const mixed = catalog.map((c, i) => ({
      ...c,
      editorialStatus: i < 40 ? ('draft' as const) : ('approved' as const),
    }));
    const h = simulate(3, mixed);
    expect(h.every((r) => Number(r.articleId.slice(1)) >= 40)).toBe(true);
  });

  it('is idempotent: re-requesting the same day returns the same assignments', () => {
    const history: AssignmentRecord[] = [];
    const first = assignDay({
      userId: 'u1',
      localDate: '2026-02-01',
      catalog,
      history,
      completed: new Set(),
    });
    history.push(...first);
    const again = assignDay({
      userId: 'u1',
      localDate: '2026-02-01',
      catalog,
      history,
      completed: new Set(),
    });
    expect(again.map((a) => a.articleId)).toEqual(first.map((a) => a.articleId));
  });

  it('is deterministic per user/day across devices but differs between users', () => {
    const input = { localDate: '2026-02-01', catalog, history: [], completed: new Set<string>() };
    const deviceA = assignDay({ ...input, userId: 'u1' });
    const deviceB = assignDay({ ...input, userId: 'u1' });
    expect(deviceA).toEqual(deviceB);
    const others = ['u2', 'u3', 'u4', 'u5', 'u6'].map(
      (u) => assignDay({ ...input, userId: u })[0]!.articleId,
    );
    expect(new Set(others).size).toBeGreaterThan(1);
  });

  it('fills only the missing slot when one already exists', () => {
    const history: AssignmentRecord[] = [
      { articleId: 'a07', localDate: '2026-02-01', slot: 'morning' },
    ];
    const a = assignDay({
      userId: 'u1',
      localDate: '2026-02-01',
      catalog,
      history,
      completed: new Set(),
    });
    expect(a[0]!.articleId).toBe('a07');
    expect(a[1]!.articleId).not.toBe('a07');
  });

  it('spreads assignments across all domains (random, not personalised)', () => {
    const h = simulate(25);
    const dom = new Map(catalog.map((c) => [c.id, c.domain]));
    const counts = new Map<string, number>();
    for (const r of h)
      counts.set(dom.get(r.articleId)!, (counts.get(dom.get(r.articleId)!) ?? 0) + 1);
    expect(counts.size).toBe(domains.length);
  });

  it('falls back to resurfacing old articles once the library is exhausted', () => {
    const small = catalog.slice(0, 20);
    const h = simulate(14, small); // 28 slots from 20 articles
    expect(h).toHaveLength(28);
    const last = h.slice(-2) as (AssignmentRecord & { isRerun?: boolean })[];
    expect(last.every((r) => r.isRerun)).toBe(true);
    // no article repeats within a 7-day window
    for (let i = 0; i < h.length; i++) {
      for (let j = i + 1; j < h.length; j++) {
        if (h[i]!.articleId === h[j]!.articleId) {
          expect(h[j]!.localDate >= addDays(h[i]!.localDate, 7)).toBe(true);
        }
      }
    }
  });

  it('still fills both slots for a tiny library', () => {
    const h = simulate(6, catalog.slice(0, 3));
    expect(h).toHaveLength(12);
    for (let i = 0; i < h.length; i += 2) expect(h[i]!.articleId).not.toBe(h[i + 1]!.articleId);
  });

  it('throws when nothing is approved', () => {
    expect(() =>
      assignDay({
        userId: 'u',
        localDate: '2026-01-01',
        catalog: [],
        history: [],
        completed: new Set(),
      }),
    ).toThrow(EmptyCatalogError);
  });

  it('seeded random is stable and roughly uniform', () => {
    const r = seededRandom('x');
    const vals = Array.from({ length: 10000 }, r);
    expect(seededRandom('x')()).toBe(vals[0]);
    const mean = vals.reduce((a, b) => a + b) / vals.length;
    expect(mean).toBeGreaterThan(0.47);
    expect(mean).toBeLessThan(0.53);
  });
});
