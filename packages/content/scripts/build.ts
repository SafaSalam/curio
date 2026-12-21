/**
 * Content pipeline: content/articles/**.md + content/topics.yaml →
 *   packages/content/generated/catalog.json   (bundled by every client)
 *   packages/content/generated/heroes/*.svg   (served by web/desktop)
 *   supabase/seed/seed.sql                    (with --seed)
 * Fails loudly on any invalid article so bad content never ships.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import type { Article, Topic, TopicRelation } from '@curio/types';
import { countWords, parseMarkdown, readingMinutes, ArticleFormatError } from '../src/markdown';
import { validateFrontmatter } from '../src/schema';
import { heroPath, heroSvg } from '../src/hero';
import type { Catalog } from '../src/catalog';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const contentDir = join(root, 'content');
const outDir = join(here, '../generated');

/** RFC 4122 v5 UUID so ids are stable across rebuilds, clients and the database. */
const NAMESPACE = '6f0b9f4e-8a57-4c9e-9e0a-2f5b3c1d7a11';
export function uuidv5(name: string, ns = NAMESPACE): string {
  const nsBytes = Buffer.from(ns.replace(/-/g, ''), 'hex');
  const h = createHash('sha1').update(nsBytes).update(name).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

interface TopicsFile {
  domains: { slug: string; name: string; theme?: string; description?: string }[];
  concepts: { slug: string; name: string; parent: string; description?: string }[];
  relations: [string, string, string?][];
}

function loadTopics() {
  const raw = parseYaml(readFileSync(join(contentDir, 'topics.yaml'), 'utf8')) as TopicsFile;
  const topics: Topic[] = [];
  const bySlug = new Map<string, Topic>();
  for (const d of raw.domains) {
    const t: Topic = {
      id: uuidv5(`topic:${d.slug}`),
      name: d.name,
      slug: d.slug,
      parentTopicId: null,
      description: d.description ?? '',
      visualTheme: d.theme ?? null,
    };
    topics.push(t);
    bySlug.set(d.slug, t);
  }
  for (const c of raw.concepts) {
    const parent = bySlug.get(c.parent);
    if (!parent)
      throw new Error(`topics.yaml: concept "${c.slug}" has unknown parent "${c.parent}"`);
    if (bySlug.has(c.slug)) throw new Error(`topics.yaml: duplicate topic slug "${c.slug}"`);
    const t: Topic = {
      id: uuidv5(`topic:${c.slug}`),
      name: c.name,
      slug: c.slug,
      parentTopicId: parent.id,
      description: c.description ?? '',
      visualTheme: null,
    };
    topics.push(t);
    bySlug.set(c.slug, t);
  }
  const relations: TopicRelation[] = raw.relations.map(([from, to, label]) => {
    const a = bySlug.get(from);
    const b = bySlug.get(to);
    if (!a || !b)
      throw new Error(`topics.yaml: relation ${from} → ${to} references an unknown topic`);
    return { fromTopicId: a.id, toTopicId: b.id, label: label ?? null };
  });
  return {
    topics,
    relations,
    bySlug,
    domains: new Set(raw.domains.map((d) => d.slug)),
    concepts: new Set(raw.concepts.map((c) => c.slug)),
  };
}

function splitFrontmatter(src: string, file: string): { meta: unknown; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(src.replace(/\r\n?/g, '\n'));
  if (!m) throw new ArticleFormatError(`${file}: missing --- frontmatter ---`);
  try {
    return { meta: parseYaml(m[1]!), body: m[2]! };
  } catch (e) {
    throw new ArticleFormatError(
      `${file}: invalid YAML frontmatter — ${e instanceof Error ? e.message.split('\n')[0] : e}`,
    );
  }
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : [],
  );
}

export function buildCatalog(): Catalog {
  const { topics, relations, bySlug, domains, concepts } = loadTopics();
  const files = walk(join(contentDir, 'articles')).sort();
  const errors: string[] = [];
  const articles: Article[] = [];
  const slugs = new Set<string>();

  for (const path of files) {
    const file = relative(root, path);
    const slug = path.split('/').pop()!.replace(/\.md$/, '');
    try {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
        throw new ArticleFormatError(`${file}: file name must be a kebab-case slug`);
      if (slugs.has(slug)) throw new ArticleFormatError(`${file}: duplicate slug "${slug}"`);
      slugs.add(slug);
      const { meta, body } = splitFrontmatter(readFileSync(path, 'utf8'), file);
      const fm = validateFrontmatter(meta, { file, domains, concepts });
      const folder = path.split('/').slice(-2, -1)[0];
      if (folder !== fm.domain)
        throw new ArticleFormatError(
          `${file}: domain "${fm.domain}" does not match folder "${folder}"`,
        );
      const blocks = parseMarkdown(body);
      const words = countWords(blocks);
      if (words < 300 || words > 1200)
        throw new ArticleFormatError(
          `${file}: ${words} words — lessons must take ~2–5 minutes (300–1200 words)`,
        );
      const domainTopic = bySlug.get(fm.domain)!;
      const published = `${fm.published}T06:00:00.000Z`;
      articles.push({
        id: uuidv5(`article:${slug}`),
        slug,
        title: fm.title,
        subtitle: fm.subtitle,
        teaser: fm.teaser,
        body: { blocks },
        heroImageUrl: heroPath(slug),
        heroImageAlt: fm.heroAlt ?? `Abstract editorial illustration for “${fm.title}”`,
        heroImageCredit: 'Generative artwork by Curio',
        topicId: domainTopic.id,
        domain: fm.domain,
        subtopic: fm.subtopic,
        estimatedReadMinutes: readingMinutes(words),
        wordCount: words,
        editorialStatus: fm.status,
        author: fm.author,
        publishedAt: published,
        updatedAt: published,
        reflectionQuestion: fm.reflection,
        sources: fm.sources,
        conceptPath: [fm.domain, ...fm.concepts],
      });
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  if (errors.length) {
    throw new Error(`Content validation failed (${errors.length}):\n${errors.join('\n')}`);
  }
  return { version: 1, generatedAt: new Date(0).toISOString(), topics, relations, articles };
}

const q = (v: string | null | undefined) => (v == null ? 'null' : `'${v.replace(/'/g, "''")}'`);

export function seedSql(c: Catalog): string {
  const lines = [
    '-- GENERATED by `pnpm db:seed:sql` from content/. Do not edit by hand.',
    '-- Idempotent: safe to re-run; updates existing rows in place.',
    'begin;',
  ];
  const ordered = [...c.topics].sort(
    (a, b) => Number(a.parentTopicId !== null) - Number(b.parentTopicId !== null),
  );
  for (const t of ordered) {
    lines.push(
      `insert into public.topics (id, name, slug, parent_topic_id, description, visual_theme) values (${q(t.id)}, ${q(t.name)}, ${q(t.slug)}, ${q(t.parentTopicId)}, ${q(t.description)}, ${q(t.visualTheme)}) on conflict (id) do update set name = excluded.name, slug = excluded.slug, parent_topic_id = excluded.parent_topic_id, description = excluded.description, visual_theme = excluded.visual_theme;`,
    );
  }
  lines.push('delete from public.topic_relations;');
  for (const r of c.relations) {
    lines.push(
      `insert into public.topic_relations (from_topic_id, to_topic_id, label) values (${q(r.fromTopicId)}, ${q(r.toTopicId)}, ${q(r.label)});`,
    );
  }
  for (const a of c.articles) {
    lines.push(
      `insert into public.articles (id, slug, title, subtitle, teaser, body, hero_image_url, hero_image_alt, hero_image_credit, topic_id, subtopic, estimated_read_minutes, word_count, editorial_status, author, reflection_question, published_at) values (${q(a.id)}, ${q(a.slug)}, ${q(a.title)}, ${q(a.subtitle)}, ${q(a.teaser)}, ${q(JSON.stringify(a.body))}::jsonb, ${q(a.heroImageUrl)}, ${q(a.heroImageAlt)}, ${q(a.heroImageCredit)}, ${q(a.topicId)}, ${q(a.subtopic)}, ${a.estimatedReadMinutes}, ${a.wordCount}, ${q(a.editorialStatus)}, ${q(a.author)}, ${q(a.reflectionQuestion)}, ${q(a.publishedAt)}) on conflict (id) do update set slug = excluded.slug, title = excluded.title, subtitle = excluded.subtitle, teaser = excluded.teaser, body = excluded.body, hero_image_url = excluded.hero_image_url, hero_image_alt = excluded.hero_image_alt, topic_id = excluded.topic_id, subtopic = excluded.subtopic, estimated_read_minutes = excluded.estimated_read_minutes, word_count = excluded.word_count, editorial_status = excluded.editorial_status, author = excluded.author, reflection_question = excluded.reflection_question, published_at = excluded.published_at;`,
    );
    lines.push(`delete from public.article_sources where article_id = ${q(a.id)};`);
    a.sources.forEach((s, i) =>
      lines.push(
        `insert into public.article_sources (article_id, title, url, publisher, source_type, publication_date, position) values (${q(a.id)}, ${q(s.title)}, ${q(s.url)}, ${q(s.publisher)}, ${q(s.sourceType)}, ${q(s.publicationDate)}, ${i});`,
      ),
    );
    lines.push(`delete from public.article_concepts where article_id = ${q(a.id)};`);
    a.conceptPath
      .slice(1)
      .forEach((slug, i) =>
        lines.push(
          `insert into public.article_concepts (article_id, topic_id, position) values (${q(a.id)}, ${q(uuidv5(`topic:${slug}`))}, ${i});`,
        ),
      );
  }
  lines.push('commit;', '');
  return lines.join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const catalog = buildCatalog();
    mkdirSync(join(outDir, 'heroes'), { recursive: true });
    writeFileSync(join(outDir, 'catalog.json'), JSON.stringify(catalog));
    for (const a of catalog.articles)
      writeFileSync(join(outDir, 'heroes', `${a.slug}.svg`), heroSvg(a.slug, a.domain));
    const byDomain = new Map<string, number>();
    for (const a of catalog.articles) byDomain.set(a.domain, (byDomain.get(a.domain) ?? 0) + 1);
    console.info(
      `✓ ${catalog.articles.length} articles, ${catalog.topics.length} topics, ${catalog.relations.length} relations`,
    );
    console.info(`  ${[...byDomain].map(([d, n]) => `${d}:${n}`).join('  ')}`);
    if (process.argv.includes('--seed')) {
      const seedPath = join(root, 'supabase/seed/seed.sql');
      writeFileSync(seedPath, seedSql(catalog));
      console.info(`✓ wrote ${relative(root, seedPath)}`);
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
