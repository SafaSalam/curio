import type { ArticleSource, SourceType } from '@curio/types';
import { SOURCE_TYPES } from '@curio/types';
import { ArticleFormatError } from './markdown';

/** Article metadata as written in a content file's frontmatter. */
export interface ArticleFrontmatter {
  title: string;
  subtitle: string;
  teaser: string;
  domain: string;
  subtopic: string;
  concepts: string[];
  published: string;
  author: string;
  status: 'draft' | 'in_review' | 'approved' | 'retired';
  reflection: string | null;
  heroAlt: string | null;
  sources: ArticleSource[];
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Validate raw frontmatter; collects every problem before throwing. */
export function validateFrontmatter(
  raw: unknown,
  ctx: { file: string; domains: ReadonlySet<string>; concepts: ReadonlySet<string> },
): ArticleFrontmatter {
  const problems: string[] = [];
  const need = (key: string, max: number): string => {
    const v = isObj(raw) ? str(raw[key]) : null;
    if (!v) problems.push(`"${key}" is required`);
    else if (v.length > max) problems.push(`"${key}" is longer than ${max} characters`);
    return v ?? '';
  };
  if (!isObj(raw)) throw new ArticleFormatError(`${ctx.file}: missing frontmatter`);

  const title = need('title', 120);
  const subtitle = need('subtitle', 300);
  const teaser = need('teaser', 200);
  const domain = need('domain', 60);
  const subtopic = need('subtopic', 80);
  if (domain && !ctx.domains.has(domain)) problems.push(`unknown domain "${domain}"`);

  const concepts = Array.isArray(raw.concepts) ? raw.concepts.map(String) : [];
  if (concepts.length === 0) problems.push('"concepts" needs at least one topic slug');
  for (const c of concepts)
    if (!ctx.concepts.has(c))
      problems.push(`unknown concept "${c}" (add it to content/topics.yaml)`);

  const publishedRaw =
    raw.published instanceof Date ? raw.published.toISOString().slice(0, 10) : str(raw.published);
  if (!publishedRaw || !/^\d{4}-\d{2}-\d{2}$/.test(publishedRaw))
    problems.push('"published" must be YYYY-MM-DD');

  const status = (str(raw.status) ?? 'approved') as ArticleFrontmatter['status'];
  if (!['draft', 'in_review', 'approved', 'retired'].includes(status))
    problems.push(`invalid status "${status}"`);

  const sources: ArticleSource[] = [];
  if (!Array.isArray(raw.sources) || raw.sources.length < 2) {
    problems.push('at least two sources are required');
  } else {
    raw.sources.forEach((s, i) => {
      if (!isObj(s)) return problems.push(`source ${i + 1} is not an object`);
      const title = str(s.title);
      const type = (str(s.type) ?? 'website') as SourceType;
      const url = str(s.url);
      if (!title) problems.push(`source ${i + 1} needs a title`);
      if (!SOURCE_TYPES.includes(type)) problems.push(`source ${i + 1} has invalid type "${type}"`);
      if (url && !/^https:\/\/[^\s]+$/.test(url))
        problems.push(`source ${i + 1} url must be https`);
      if (!url && !str(s.publisher)) problems.push(`source ${i + 1} needs a url or a publisher`);
      sources.push({
        title: title ?? '',
        url,
        publisher: str(s.publisher),
        sourceType: type,
        publicationDate: s.date == null ? null : String(s.date),
      });
    });
  }

  if (problems.length) throw new ArticleFormatError(`${ctx.file}:\n  - ${problems.join('\n  - ')}`);
  return {
    title,
    subtitle,
    teaser,
    domain,
    subtopic,
    concepts,
    published: publishedRaw!,
    author: str(raw.author) ?? 'Curio Editors',
    status,
    reflection: str(raw.reflection),
    heroAlt: str(raw.heroAlt),
    sources,
  };
}
