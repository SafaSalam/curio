'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { CheckIcon, EmptyState, LessonRow, LoadingState, SearchIcon } from '@curio/ui';
import type { Article } from '@curio/types';
import { heroSrc, index } from '@/lib/catalog';
import { useCurio, useStoreState } from '@/lib/curio';
import { formatLocalDate } from '@/lib/format';

const TABS = [
  { id: 'saved', label: 'Saved' },
  { id: 'completed', label: 'Completed' },
  { id: 'history', label: 'Reading history' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const link = (p: { href: string; className: string; children: ReactNode }) => (
  <Link href={p.href} className={`${p.className} no-underline`}>
    {p.children}
  </Link>
);

export function Library() {
  const { store } = useCurio();
  const state = useStoreState(store);
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'saved') as Tab;
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState<string | null>(null);

  const items = useMemo(() => {
    if (!store || !state) return [];
    let rows: { article: Article | undefined; caption: string; aside: ReactNode; key: string }[];
    if (tab === 'saved') {
      rows = Object.entries(state.saved)
        .sort(([, a], [, b]) => (a.savedAt < b.savedAt ? 1 : -1))
        .map(([id, s]) => ({
          article: index.byId.get(id),
          caption: `Saved ${new Date(s.savedAt).toLocaleDateString()}`,
          aside: null,
          key: id,
        }));
    } else if (tab === 'completed') {
      rows = store.completedIds().map((id) => ({
        article: index.byId.get(id),
        caption: `Read ${new Date(state.progress[id]!.completedAt!).toLocaleDateString()}`,
        aside: (
          <span className="c-badge c-badge--done">
            <CheckIcon width={12} height={12} /> Read
          </span>
        ),
        key: id,
      }));
    } else {
      rows = store.history().map((h) => ({
        article: h.article,
        caption: `${formatLocalDate(h.localDate)} · ${h.slot}`,
        aside:
          h.status === 'completed' ? (
            <span className="c-badge c-badge--done">Read</span>
          ) : h.status === 'missed' ? (
            <span className="c-badge">Missed</span>
          ) : (
            <span className="c-badge">{h.status === 'opened' ? 'Started' : 'Unread'}</span>
          ),
        key: h.key,
      }));
    }
    const q = query.trim().toLowerCase();
    return rows
      .filter((r): r is typeof r & { article: Article } => r.article !== undefined)
      .filter((r) => !domain || r.article.domain === domain)
      .filter(
        (r) =>
          !q ||
          [
            r.article.title,
            r.article.subtitle,
            r.article.teaser,
            r.article.subtopic,
            index.domainName(r.article.domain),
          ].some((t) => t.toLowerCase().includes(q)),
      );
  }, [store, state, tab, query, domain]);

  if (!store || !state)
    return (
      <div className="page">
        <LoadingState />
      </div>
    );

  const domainsPresent = [...new Set(items.map((i) => i.article.domain))];
  const allDomains = index.domains.filter(
    (d) => domainsPresent.includes(d.slug) || d.slug === domain,
  );

  return (
    <div className="page pt-10 max-w-[880px]">
      <h1 className="page-title">My Library</h1>
      <p className="c-dek mt-3 text-[19px]">
        Everything you&rsquo;ve saved, finished and been sent — searchable, and never a feed.
      </p>

      <div role="tablist" aria-label="Library sections" className="flex gap-2 mt-8 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className="c-chip"
            onClick={() => router.replace(`/library?tab=${t.id}`)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <label className="relative block">
          <span className="c-sr-only">Search your library</span>
          <SearchIcon
            width={16}
            height={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle"
          />
          <input
            className="c-input"
            style={{ paddingLeft: 36 }}
            type="search"
            placeholder="Search titles, topics, ideas…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {allDomains.length > 1 || domain ? (
          <div className="flex gap-2 flex-wrap" role="group" aria-label="Filter by category">
            <button className="c-chip" aria-pressed={!domain} onClick={() => setDomain(null)}>
              All
            </button>
            {allDomains.map((d) => (
              <button
                key={d.slug}
                className="c-chip"
                aria-pressed={domain === d.slug}
                onClick={() => setDomain(domain === d.slug ? null : d.slug)}
              >
                {d.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <section role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label} className="mt-4">
        {items.length === 0 ? (
          <EmptyState
            title={
              query || domain
                ? 'Nothing matches'
                : tab === 'saved'
                  ? 'Nothing saved yet'
                  : tab === 'completed'
                    ? 'No finished lessons yet'
                    : 'No history yet'
            }
          >
            {query || domain
              ? 'Try a different word or clear the filter.'
              : tab === 'saved'
                ? 'Tap the bookmark on any lesson to keep it here.'
                : 'Your lessons will collect here as you read them.'}
          </EmptyState>
        ) : (
          items.map((r) => (
            <LessonRow
              key={r.key}
              article={r.article}
              domainName={index.domainName(r.article.domain)}
              heroSrc={heroSrc(r.article.slug)}
              href={`/read/${r.article.slug}`}
              caption={r.caption}
              aside={r.aside}
              renderLink={link}
            />
          ))
        )}
      </section>
    </div>
  );
}
