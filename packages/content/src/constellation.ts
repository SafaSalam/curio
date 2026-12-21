import type { Article, Topic, TopicRelation } from '@curio/types';
import type { Catalog } from './catalog';

/**
 * Builds the "knowledge constellation": a star map of what a reader has
 * explored. Nodes are concepts touched by completed articles, clustered
 * around their home domains. Edges are ONLY:
 *   - concept → home domain (structural), and
 *   - curated topic relations from content/topics.yaml where both ends are lit.
 * Nothing is connected at random.
 */

export interface StarNode {
  id: string;
  slug: string;
  label: string;
  kind: 'domain' | 'concept';
  domain: string;
  /** Number of completed articles touching this node. */
  weight: number;
  /** Layout in a 0..1000 × 0..640 canvas. */
  x: number;
  y: number;
  articleSlugs: string[];
}

export interface StarEdge {
  from: string;
  to: string;
  kind: 'parent' | 'relation';
  label: string | null;
}

export interface Milestone {
  id: string;
  label: string;
  reached: boolean;
  progress: number;
}

export interface Constellation {
  nodes: StarNode[];
  edges: StarEdge[];
  domainsExplored: number;
  totalDomains: number;
  completedCount: number;
  milestones: Milestone[];
}

const CANVAS = { w: 1000, h: 640 };

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Stable positions: domains on an ellipse, concepts orbiting their domain. */
export function layoutDomains(domains: Topic[]): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const sorted = [...domains].sort((a, b) => a.slug.localeCompare(b.slug));
  sorted.forEach((d, i) => {
    const a = (i / sorted.length) * Math.PI * 2 - Math.PI / 2;
    const jitter = (hash(d.slug) - 0.5) * 0.18;
    out.set(d.id, {
      x: CANVAS.w / 2 + Math.cos(a + jitter) * CANVAS.w * 0.38,
      y: CANVAS.h / 2 + Math.sin(a + jitter) * CANVAS.h * 0.36,
    });
  });
  return out;
}

export function buildConstellation(
  catalog: Catalog,
  completedArticleIds: Iterable<string>,
): Constellation {
  const topicsById = new Map(catalog.topics.map((t) => [t.id, t]));
  const topicsBySlug = new Map(catalog.topics.map((t) => [t.slug, t]));
  const domains = catalog.topics.filter((t) => t.parentTopicId === null);
  const domainPos = layoutDomains(domains);
  const completed = new Set(completedArticleIds);
  const articles = catalog.articles.filter((a) => completed.has(a.id));

  const nodes = new Map<string, StarNode>();
  const touch = (t: Topic, a: Article) => {
    const domain = t.parentTopicId ? topicsById.get(t.parentTopicId)! : t;
    let n = nodes.get(t.id);
    if (!n) {
      const base = domainPos.get(domain.id)!;
      let x = base.x;
      let y = base.y;
      if (t.parentTopicId) {
        const ang = hash(t.slug) * Math.PI * 2;
        const dist = 48 + hash(`${t.slug}#r`) * 62;
        x = Math.min(CANVAS.w - 24, Math.max(24, base.x + Math.cos(ang) * dist));
        y = Math.min(CANVAS.h - 24, Math.max(24, base.y + Math.sin(ang) * dist));
      }
      n = {
        id: t.id,
        slug: t.slug,
        label: t.name,
        kind: t.parentTopicId ? 'concept' : 'domain',
        domain: domain.slug,
        weight: 0,
        x: Math.round(x),
        y: Math.round(y),
        articleSlugs: [],
      };
      nodes.set(t.id, n);
    }
    if (!n.articleSlugs.includes(a.slug)) {
      n.weight++;
      n.articleSlugs.push(a.slug);
    }
  };

  for (const a of articles) {
    const domain = topicsById.get(a.topicId);
    if (domain) touch(domain, a);
    for (const slug of a.conceptPath) {
      const t = topicsBySlug.get(slug);
      if (!t) continue;
      touch(t, a);
      // a concept homed in another domain also lights that domain's star
      const home = t.parentTopicId ? topicsById.get(t.parentTopicId) : undefined;
      if (home) touch(home, a);
    }
  }

  const edges: StarEdge[] = [];
  for (const n of nodes.values()) {
    const t = topicsById.get(n.id)!;
    if (t.parentTopicId && nodes.has(t.parentTopicId)) {
      edges.push({ from: t.parentTopicId, to: t.id, kind: 'parent', label: null });
    }
  }
  for (const r of catalog.relations as TopicRelation[]) {
    if (nodes.has(r.fromTopicId) && nodes.has(r.toTopicId)) {
      edges.push({ from: r.fromTopicId, to: r.toTopicId, kind: 'relation', label: r.label });
    }
  }

  const domainsExplored = new Set(articles.map((a) => a.domain)).size;
  const count = articles.length;
  const milestone = (id: string, label: string, value: number, target: number): Milestone => ({
    id,
    label,
    reached: value >= target,
    progress: Math.min(1, value / target),
  });

  return {
    nodes: [...nodes.values()],
    edges,
    domainsExplored,
    totalDomains: domains.length,
    completedCount: count,
    milestones: [
      milestone('first-light', 'First light — your first lesson', count, 1),
      milestone('week', 'Fourteen lessons — a full week of curiosity', count, 14),
      milestone('cartographer', 'Cartographer — explore 7 domains', domainsExplored, 7),
      milestone('polymath', 'Polymath — touch every domain', domainsExplored, domains.length),
      milestone(
        'bridge-builder',
        'Bridge builder — 10 cross-topic links',
        edges.filter((e) => e.kind === 'relation').length,
        10,
      ),
    ],
  };
}

export const CONSTELLATION_CANVAS = CANVAS;
