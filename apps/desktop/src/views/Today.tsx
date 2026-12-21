import { buildConstellation } from '@curio/content';
import {
  CheckIcon,
  ConstellationMap,
  EmptyState,
  LessonCard,
  LessonRow,
  LoadingState,
} from '@curio/ui';
import type { ReactNode } from 'react';
import { catalog, heroSrc, index } from '../catalog';
import { useCurio, useNextDelivery, useNow, useStoreState } from '../curio';
import { formatDate, formatLocalDate, formatTime, relativeUntil } from '../format';
import { openPopup } from '../platform';
import { navigate } from '../router';

export const hashLink = (p: {
  href: string;
  className: string;
  children: ReactNode;
  'aria-label'?: string;
}) => (
  <a href={`#${p.href}`} className={`${p.className} no-underline`} aria-label={p['aria-label']}>
    {p.children}
  </a>
);

export function TodayView() {
  const { store } = useCurio();
  const state = useStoreState(store);
  const now = useNow();
  const next = useNextDelivery(state, now);

  if (!store || !state)
    return (
      <div className="page">
        <LoadingState label="Preparing today's lessons" />
      </div>
    );

  const tz = state.prefs.timezone;
  const today = store.today(now);
  const history = store
    .history(now)
    .filter((h) => h.localDate < today.localDate)
    .slice(0, 5);
  const constellation = buildConstellation(catalog, store.completedIds());
  const greeting =
    now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';

  const card = (slot: 'morning' | 'evening') => {
    const a = today[slot];
    if (!a)
      return (
        <div className="c-card" style={{ minHeight: 320 }}>
          <EmptyState title="No lesson yet">
            Lessons appear here once the library is available.
          </EmptyState>
        </div>
      );
    const due = new Date(a.scheduledFor);
    const sealed = due > now && a.status === 'scheduled' && !store.isDelivered(a.key);
    return (
      <LessonCard
        article={a.article}
        domainName={index.domainName(a.article.domain)}
        slot={slot}
        heroSrc={heroSrc(a.article.slug)}
        status={a.status}
        sealedUntil={sealed ? formatTime(due, tz) : null}
        href={`/read/${a.article.slug}`}
        progress={store.progressOf(a.articleId)?.progress}
        renderLink={hashLink}
        onOpenEarly={async () => {
          await store.markDelivery(a.key, 'opened', 'opened early from dashboard');
          navigate(`/read/${a.article.slug}`);
        }}
      />
    );
  };

  const preview = today.morning ?? today.evening;

  return (
    <div className="page pt-8 pb-12">
      {!state.prefs.onboarded ? (
        <div className="c-alert mb-8 flex flex-wrap items-center justify-between gap-3">
          <span>Welcome to Curio. Choose when your two daily lessons arrive.</span>
          <a href="#/welcome" className="c-btn c-btn--primary c-btn--small no-underline">
            Set my schedule
          </a>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
        <div>
          <p className="c-kicker" style={{ color: 'var(--c-text-subtle)' }}>
            {greeting}
            {state.prefs.displayName ? `, ${state.prefs.displayName}` : ''}
          </p>
          <h1 className="page-title mt-2">Today&rsquo;s Lessons</h1>
        </div>
        <div className="text-right">
          <p className="c-meta justify-end">{formatDate(now, tz)}</p>
          {next ? (
            <p className="c-meta justify-end">
              Next delivery: {next.slot} at {formatTime(next.at, tz)} ({relativeUntil(next.at, now)}
              )
            </p>
          ) : null}
        </div>
      </div>

      <section aria-label="Today's two lessons" className="grid gap-6 md:grid-cols-2">
        {card('morning')}
        {card('evening')}
      </section>

      <div className="grid gap-10 lg:grid-cols-[1fr_340px] mt-12">
        <section aria-labelledby="archive-title">
          <div className="flex items-baseline justify-between border-b border-rule pb-3">
            <h2 id="archive-title" className="section-title">
              From your archive
            </h2>
            <a href="#/library?tab=history" className="font-sans text-[13px] text-muted">
              View all
            </a>
          </div>
          {history.length === 0 ? (
            <p className="font-sans text-[15px] text-muted py-6">
              Earlier lessons are kept here, including ones you miss. Nothing piles up.
            </p>
          ) : (
            history.map((h) => (
              <LessonRow
                key={h.key}
                article={h.article}
                domainName={index.domainName(h.article.domain)}
                heroSrc={heroSrc(h.article.slug)}
                href={`/read/${h.article.slug}`}
                caption={`${formatLocalDate(h.localDate)} · ${h.slot}`}
                renderLink={hashLink}
                aside={
                  h.status === 'completed' ? (
                    <span className="c-badge c-badge--done">
                      <CheckIcon width={12} height={12} /> Read
                    </span>
                  ) : h.status === 'missed' ? (
                    <span className="c-badge">Missed</span>
                  ) : null
                }
              />
            ))
          )}
          {preview ? (
            <p className="font-sans text-[13px] text-subtle mt-6">
              Lessons arrive in a small reading window at delivery time.{' '}
              <button
                className="c-btn c-btn--ghost c-btn--small"
                onClick={() => void openPopup(preview.key)}
              >
                Preview the lesson window
              </button>
            </p>
          ) : null}
        </section>
        <aside aria-labelledby="constellation-title">
          <div className="flex items-baseline justify-between border-b border-rule pb-3 mb-4">
            <h2 id="constellation-title" className="section-title">
              Your constellation
            </h2>
            <a href="#/constellation" className="font-sans text-[13px] text-muted">
              Explore
            </a>
          </div>
          <a
            href="#/constellation"
            aria-label="Open your knowledge constellation"
            className="block no-underline"
          >
            <ConstellationMap
              model={constellation}
              compact
              reducedMotion={state.prefs.reduceMotion}
            />
          </a>
          <p className="c-meta mt-3">
            {constellation.completedCount} lesson{constellation.completedCount === 1 ? '' : 's'}{' '}
            read · {constellation.domainsExplored} of {constellation.totalDomains} domains explored
          </p>
        </aside>
      </div>
    </div>
  );
}
