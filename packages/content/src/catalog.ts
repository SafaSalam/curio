import type { Article, ArticleSummary, Topic, TopicRelation } from '@curio/types';

/** The bundled content catalog produced by `pnpm content:build`. */
export interface Catalog {
  version: number;
  generatedAt: string;
  topics: Topic[];
  relations: TopicRelation[];
  articles: Article[];
}

export function summarize(a: Article): ArticleSummary {
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    subtitle: a.subtitle,
    teaser: a.teaser,
    heroImageUrl: a.heroImageUrl,
    heroImageAlt: a.heroImageAlt,
    topicId: a.topicId,
    domain: a.domain,
    subtopic: a.subtopic,
    estimatedReadMinutes: a.estimatedReadMinutes,
    wordCount: a.wordCount,
    editorialStatus: a.editorialStatus,
    publishedAt: a.publishedAt,
  };
}

export class CatalogIndex {
  readonly byId = new Map<string, Article>();
  readonly bySlug = new Map<string, Article>();
  readonly topicsById = new Map<string, Topic>();
  readonly topicsBySlug = new Map<string, Topic>();

  constructor(readonly catalog: Catalog) {
    for (const a of catalog.articles) {
      this.byId.set(a.id, a);
      this.bySlug.set(a.slug, a);
    }
    for (const t of catalog.topics) {
      this.topicsById.set(t.id, t);
      this.topicsBySlug.set(t.slug, t);
    }
  }

  get approved(): Article[] {
    return this.catalog.articles.filter((a) => a.editorialStatus === 'approved');
  }

  get domains(): Topic[] {
    return this.catalog.topics.filter((t) => t.parentTopicId === null);
  }

  domainName(slug: string): string {
    return this.topicsBySlug.get(slug)?.name ?? slug;
  }
}
