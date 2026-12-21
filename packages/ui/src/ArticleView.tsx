'use client';

import type { Article } from '@curio/types';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArticleBody } from './ArticleBody';
import { BookmarkIcon, CheckIcon, ShareIcon } from './icons';
import { useReadingTracker } from './hooks';

export interface ArticleViewProps {
  article: Article;
  domainName: string;
  heroSrc: string;
  slotLabel?: string | null;
  saved: boolean;
  completed: boolean;
  initialProgress?: number;
  reflections?: { id: string; response: string; createdAt: string }[];
  onToggleSave: () => void;
  onComplete: () => void;
  onShare: () => void;
  onReflect?: (text: string) => Promise<void>;
  onProgress?: (percent: number, seconds: number) => void;
  /** Scroll container (popup windows scroll an inner element). */
  scroller?: RefObject<HTMLElement | null>;
  compact?: boolean;
  topSlot?: ReactNode;
  resolveImage?: (src: string) => string;
}

const dateFmt = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric' }).format(
    new Date(iso),
  );

export function ArticleView(props: ArticleViewProps) {
  const { article, domainName, saved, completed } = props;
  const bodyRef = useRef<HTMLDivElement>(null);
  const percent = useReadingTracker(bodyRef, (p, s) => props.onProgress?.(p, s), {
    scroller: props.scroller,
  });
  const shown = completed ? 100 : Math.max(percent, 0);
  const resumeAt = props.initialProgress ?? 0;
  const [resumeDismissed, setResumeDismissed] = useState(false);

  const resume = () => {
    const el = bodyRef.current;
    if (!el) return;
    const y = el.offsetTop + (el.offsetHeight * resumeAt) / 100 - 120;
    (props.scroller?.current ?? window).scrollTo({ top: y, behavior: 'smooth' });
    setResumeDismissed(true);
  };

  return (
    <article className="c-article-wrap" aria-labelledby="article-title">
      <div
        className="c-progress"
        role="progressbar"
        aria-label="Reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={shown}
      >
        <span style={{ transform: `scaleX(${shown / 100})` }} />
      </div>
      {props.topSlot}
      <header className="c-article">
        <div className="c-article__header" style={props.compact ? { paddingTop: 24 } : undefined}>
          <span className="c-kicker">
            {props.slotLabel ? (
              <>
                {props.slotLabel}
                <span className="c-dot" />
              </>
            ) : null}
            {domainName}
            <span className="c-dot" />
            {article.subtopic}
          </span>
          <h1 id="article-title" className="c-display c-article__title">
            {article.title}
          </h1>
          <p className="c-dek c-article__dek">{article.subtitle}</p>
          <div className="c-meta">
            <span>{article.author}</span>
            <span aria-hidden>·</span>
            <time dateTime={article.publishedAt}>{dateFmt(article.publishedAt)}</time>
            <span aria-hidden>·</span>
            <span>{article.estimatedReadMinutes} min read</span>
            <span aria-hidden>·</span>
            <span>{article.wordCount.toLocaleString()} words</span>
            {completed ? (
              <span className="c-badge c-badge--done">
                <CheckIcon width={12} height={12} /> Completed
              </span>
            ) : null}
          </div>
        </div>
      </header>
      <figure className="c-figure c-article__hero">
        <img className="c-hero" src={props.heroSrc} alt={article.heroImageAlt} />
        {article.heroImageCredit ? (
          <figcaption className="c-figcaption">{article.heroImageCredit}</figcaption>
        ) : null}
      </figure>

      <div className="c-article">
        {!completed && resumeAt > 5 && resumeAt < 95 && !resumeDismissed ? (
          <div
            className="c-alert"
            role="status"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 24,
            }}
          >
            <span>You were {Math.round(resumeAt)}% of the way through.</span>
            <button className="c-btn c-btn--small c-btn--secondary" onClick={resume}>
              Resume reading
            </button>
          </div>
        ) : null}
        <div ref={bodyRef}>
          <ArticleBody blocks={article.body.blocks} resolveImage={props.resolveImage} />
        </div>

        {article.reflectionQuestion ? (
          <Reflection
            question={article.reflectionQuestion}
            past={props.reflections ?? []}
            onReflect={props.onReflect}
          />
        ) : null}

        <section className="c-sources" aria-labelledby="sources-title">
          <h2 id="sources-title">Sources &amp; further reading</h2>
          <ol>
            {article.sources.map((s, i) => (
              <li key={i}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.title}
                  </a>
                ) : (
                  <cite>{s.title}</cite>
                )}
                {s.publisher ? <>. {s.publisher}</> : null}
                {s.publicationDate ? <> ({s.publicationDate})</> : null}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="c-actions" role="toolbar" aria-label="Lesson actions">
        <span className="c-meta">{completed ? 'Lesson complete' : `${shown}% read`}</span>
        <div className="c-actions__group">
          <button
            className="c-icon-btn"
            aria-pressed={saved}
            aria-label={saved ? 'Remove from library' : 'Save to library'}
            onClick={props.onToggleSave}
          >
            <BookmarkIcon filled={saved} />
          </button>
          <button className="c-icon-btn" aria-label="Share this lesson" onClick={props.onShare}>
            <ShareIcon />
          </button>
          <button
            className={`c-btn ${completed ? 'c-btn--success' : 'c-btn--primary'}`}
            onClick={props.onComplete}
            disabled={completed}
            aria-label={completed ? 'Lesson completed' : 'Mark lesson as complete'}
          >
            <CheckIcon /> {completed ? 'Completed' : 'Mark complete'}
          </button>
        </div>
      </div>
    </article>
  );
}

function Reflection({
  question,
  past,
  onReflect,
}: {
  question: string;
  past: { id: string; response: string; createdAt: string }[];
  onReflect?: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!onReflect || !text.trim()) return;
    setState('saving');
    try {
      await onReflect(text);
      setText('');
      setState('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
      setState('error');
    }
  };
  return (
    <section className="c-reflection" aria-labelledby="reflection-title">
      <h2 id="reflection-title">A question to carry</h2>
      <p className="c-reflection__q">{question}</p>
      {onReflect ? (
        <>
          <label htmlFor="reflection-input" className="c-sr-only">
            Your reflection
          </label>
          <textarea
            id="reflection-input"
            className="c-textarea"
            placeholder="Write a few private lines…"
            maxLength={4000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (state !== 'idle') setState('idle');
            }}
          />
          <div className="c-reflection__row">
            <span className="c-help" aria-live="polite">
              {state === 'saved' ? (
                'Saved privately.'
              ) : state === 'error' ? (
                <span className="c-error-text">{error}</span>
              ) : (
                'Only you can see this.'
              )}
            </span>
            <button
              className="c-btn c-btn--secondary c-btn--small"
              onClick={submit}
              disabled={!text.trim() || state === 'saving'}
            >
              {state === 'saving' ? 'Saving…' : 'Save reflection'}
            </button>
          </div>
        </>
      ) : null}
      {past.map((r) => (
        <p key={r.id} className="c-reflection__past">
          {r.response}
        </p>
      ))}
    </section>
  );
}
