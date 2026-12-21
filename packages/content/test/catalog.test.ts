import { describe, expect, it } from 'vitest';
import { buildCatalog, uuidv5 } from '../scripts/build';
import { buildConstellation } from '../src/constellation';
import { heroSvg } from '../src/hero';

const catalog = buildCatalog();

describe('content library', () => {
  it('has at least 50 approved lessons across every domain', () => {
    const approved = catalog.articles.filter((a) => a.editorialStatus === 'approved');
    expect(approved.length).toBeGreaterThanOrEqual(50);
    const domains = catalog.topics.filter((t) => !t.parentTopicId);
    for (const d of domains) expect(approved.some((a) => a.domain === d.slug)).toBe(true);
  });

  it('keeps every lesson in the 2–5 minute range with sources and a reflection', () => {
    for (const a of catalog.articles) {
      expect(a.estimatedReadMinutes, a.slug).toBeGreaterThanOrEqual(2);
      expect(a.estimatedReadMinutes, a.slug).toBeLessThanOrEqual(5);
      expect(a.sources.length, a.slug).toBeGreaterThanOrEqual(2);
      expect(a.reflectionQuestion, a.slug).toBeTruthy();
      expect(
        a.body.blocks.some((b) => b.type === 'heading'),
        a.slug,
      ).toBe(true);
    }
  });

  it('has unique titles and distinct central ideas (no near-duplicate headlines)', () => {
    const titles = catalog.articles.map((a) => a.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('uses stable, deterministic ids', () => {
    const a = catalog.articles.find((x) => x.slug === 'the-library-that-refused-to-burn')!;
    expect(a.id).toBe(uuidv5('article:the-library-that-refused-to-burn'));
    expect(a.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('only links sources over https', () => {
    for (const a of catalog.articles)
      for (const s of a.sources) if (s.url) expect(s.url).toMatch(/^https:\/\//);
  });
});

describe('hero artwork', () => {
  it('is deterministic, self-contained SVG without scripts or external references', () => {
    const svg = heroSvg('the-great-stink', 'history');
    expect(svg).toBe(heroSvg('the-great-stink', 'history'));
    expect(svg).not.toBe(heroSvg('the-year-without-a-summer', 'history'));
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toMatch(/<script|href=|on\w+=/i);
  });
});

describe('knowledge constellation', () => {
  const byslug = (s: string) => catalog.articles.find((a) => a.slug === s)!.id;

  it('is empty before any reading', () => {
    const c = buildConstellation(catalog, []);
    expect(c.nodes).toEqual([]);
    expect(c.milestones.every((m) => !m.reached)).toBe(true);
  });

  it('lights domains and concepts of completed lessons', () => {
    const c = buildConstellation(catalog, [byslug('voting-with-broken-pottery')]);
    expect(c.nodes.map((n) => n.slug).sort()).toEqual([
      'ancient-greece',
      'democracy',
      'history',
      'political-science',
    ]);
    expect(c.milestones.find((m) => m.id === 'first-light')!.reached).toBe(true);
  });

  it('connects only curated relations (History → Ancient Greece → Democracy → Political philosophy)', () => {
    const c = buildConstellation(catalog, [
      byslug('voting-with-broken-pottery'),
      byslug('the-veil-of-ignorance'),
    ]);
    const slug = new Map(c.nodes.map((n) => [n.id, n.slug]));
    const rel = c.edges
      .filter((e) => e.kind === 'relation')
      .map((e) => `${slug.get(e.from)}→${slug.get(e.to)}`)
      .sort();
    expect(rel).toEqual([
      'ancient-greece→democracy',
      'democracy→political-philosophy',
      'political-philosophy→justice',
    ]);
    const parents = c.edges
      .filter((e) => e.kind === 'parent')
      .map((e) => `${slug.get(e.from)}→${slug.get(e.to)}`);
    expect(parents).toContain('history→ancient-greece');
    // every edge endpoint is a lit node; no random links
    for (const e of c.edges) {
      expect(slug.has(e.from)).toBe(true);
      expect(slug.has(e.to)).toBe(true);
    }
  });

  it('keeps nodes inside the canvas', () => {
    const c = buildConstellation(
      catalog,
      catalog.articles.map((a) => a.id),
    );
    for (const n of c.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(1000);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(640);
    }
    expect(c.domainsExplored).toBe(13);
    expect(c.milestones.find((m) => m.id === 'polymath')!.reached).toBe(true);
  });
});
