'use client';

import type { ArticleSummary } from '@curio/types';
import type { ReactNode } from 'react';
import { CheckIcon, ClockIcon, MoonIcon, SunIcon } from './icons';

export interface LessonCardProps {
  article: ArticleSummary;
  domainName: string;
  slot: 'morning' | 'evening';
  heroSrc: string;
  status: 'scheduled' | 'delivered' | 'opened' | 'completed' | 'missed';
  /** When set, the lesson is still sealed until this human-readable time. */
  sealedUntil?: string | null;
  href: string;
  progress?: number;
  /** Render prop for the link element so each platform can use its router. */
  renderLink?: (props: {
    href: string;
    className: string;
    children: ReactNode;
    'aria-label'?: string;
  }) => ReactNode;
  onOpenEarly?: () => void;
}

export function LessonCard(p: LessonCardProps) {
  const sealed = Boolean(p.sealedUntil);
  const SlotIcon = p.slot === 'morning' ? SunIcon : MoonIcon;
  const Link =
    p.renderLink ??
    ((l: { href: string; className: string; children: ReactNode }) => (
      <a href={l.href} className={l.className}>
        {l.children}
      </a>
    ));
  return (
    <article
      className={`c-card${sealed ? ' c-card--sealed' : ''}`}
      aria-label={`${p.slot === 'morning' ? 'Morning' : 'Evening'} lesson`}
    >
      <div className="c-card__imgwrap">
        <img className="c-card__img" src={p.heroSrc} alt={sealed ? '' : p.article.heroImageAlt} />
        {sealed ? (
          <div className="c-card__seal">
            <div>
              <span className="c-kicker" style={{ color: '#fff' }}>
                Sealed until
              </span>
              <strong>{p.sealedUntil}</strong>
            </div>
          </div>
        ) : null}
      </div>
      <div className="c-card__body">
        <span className="c-kicker">
          <SlotIcon width={14} height={14} />
          {p.slot === 'morning' ? 'Morning reading' : 'Evening reading'}
          {!sealed ? (
            <>
              <span className="c-dot" />
              {p.domainName}
            </>
          ) : null}
        </span>
        <h2 className="c-card__title">{sealed ? 'A surprise is on its way' : p.article.title}</h2>
        <p className="c-card__dek">
          {sealed
            ? 'Your evening lesson unlocks at its delivery time. No previews — that’s half the fun.'
            : p.article.subtitle}
        </p>
        <div className="c-card__foot">
          <span className="c-meta">
            <ClockIcon width={14} height={14} /> {p.article.estimatedReadMinutes} min
            {p.status === 'completed' ? (
              <span className="c-badge c-badge--done">
                <CheckIcon width={12} height={12} /> Read
              </span>
            ) : p.progress && p.progress > 0 ? (
              <span className="c-badge">{Math.round(p.progress)}% read</span>
            ) : p.status === 'missed' ? (
              <span className="c-badge">In your archive</span>
            ) : null}
          </span>
          {sealed ? (
            p.onOpenEarly ? (
              <button className="c-btn c-btn--ghost c-btn--small" onClick={p.onOpenEarly}>
                Open early
              </button>
            ) : null
          ) : (
            Link({
              href: p.href,
              className: `c-btn ${p.status === 'completed' ? 'c-btn--secondary' : 'c-btn--primary'}`,
              children:
                p.status === 'completed'
                  ? 'Read again'
                  : p.progress && p.progress > 5
                    ? 'Continue reading'
                    : 'Begin reading',
              'aria-label': `${p.status === 'completed' ? 'Read again' : 'Begin reading'}: ${p.article.title}`,
            })
          )}
        </div>
      </div>
    </article>
  );
}

export function LessonRow({
  article,
  domainName,
  heroSrc,
  href,
  aside,
  caption,
  renderLink,
}: {
  article: ArticleSummary;
  domainName: string;
  heroSrc: string;
  href: string;
  aside?: ReactNode;
  caption?: string;
  renderLink?: LessonCardProps['renderLink'];
}) {
  const inner = (
    <>
      <img className="c-row__img" src={heroSrc} alt="" loading="lazy" />
      <div>
        <span className="c-kicker">
          {domainName}
          {caption ? (
            <>
              <span className="c-dot" />
              {caption}
            </>
          ) : null}
        </span>
        <h3 className="c-row__title">{article.title}</h3>
        <span className="c-meta">{article.estimatedReadMinutes} min read</span>
      </div>
      <div>{aside}</div>
    </>
  );
  return renderLink ? (
    renderLink({ href, className: 'c-row', children: inner })
  ) : (
    <a href={href} className="c-row">
      {inner}
    </a>
  );
}
