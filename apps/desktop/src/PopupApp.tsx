import { CurioStore, type LocalState } from '@curio/database';
import { deviceTimeZone } from '@curio/scheduling';
import {
  ArticleView,
  CloseIcon,
  ErrorBoundary,
  ExpandIcon,
  LoadingState,
  MoonIcon,
  SunIcon,
  EmptyState,
} from '@curio/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyPopupAction, EVENTS, type PopupAction } from './bridge';
import { catalog, heroSrc, index } from './catalog';
import { applyAppearance, logger } from './curio';
import * as native from './platform';

interface Backend {
  state: LocalState | null;
  act: (a: PopupAction) => void;
}

/** In the app: a view onto the main window's store. In a browser: its own store. */
function useBackend(): Backend {
  const [state, setState] = useState<LocalState | null>(null);
  const storeRef = useRef<CurioStore | null>(null);

  useEffect(() => {
    if (native.isTauri) {
      let off: (() => void) | undefined;
      void native
        .on<LocalState>(EVENTS.state, (s) => setState(s))
        .then((u) => {
          off = u;
          void native.emitTo('main', EVENTS.requestState);
        });
      return () => off?.();
    }
    let unsub: (() => void) | undefined;
    void (async () => {
      const s = await CurioStore.open({
        storage: await native.openStorage(),
        catalog,
        platform: 'desktop',
        deviceId: 'browser-popup',
        timezone: deviceTimeZone(),
        logger,
      });
      await s.ensureAssignments();
      storeRef.current = s;
      setState(s.state);
      unsub = s.subscribe(setState);
    })();
    return () => unsub?.();
  }, []);

  const act = useCallback((a: PopupAction) => {
    if (native.isTauri) void native.emitTo('main', EVENTS.action, a);
    else if (storeRef.current) void applyPopupAction(storeRef.current, a, native.showMain);
  }, []);

  return { state, act };
}

export function PopupApp() {
  const { state, act } = useBackend();
  const [key, setKey] = useState<string | null>(native.initialPopupKey);
  const scroller = useRef<HTMLDivElement>(null);

  // A later delivery reuses this window instead of opening a second one.
  useEffect(() => {
    let off: (() => void) | undefined;
    void native
      .on<string>(EVENTS.popupShow, (k) => {
        setKey(k);
        scroller.current?.scrollTo({ top: 0 });
      })
      .then((u) => (off = u));
    return () => off?.();
  }, []);

  useEffect(() => native.interceptExternalLinks(), []);
  useEffect(() => {
    if (state) applyAppearance(state);
  }, [state]);

  const assignment = key && state ? state.assignments[key] : undefined;
  const article = assignment ? index.byId.get(assignment.articleId) : undefined;

  // Mark the lesson opened once per delivery shown in this window.
  const hasAssignment = Boolean(assignment);
  useEffect(() => {
    if (key && hasAssignment) act({ type: 'opened', key });
  }, [key, hasAssignment, act]);

  const progress = article && state ? state.progress[article.id] : undefined;
  const reflections = useMemo(
    () => (article && state ? state.reflections.filter((r) => r.articleId === article.id) : []),
    [state, article],
  );
  const slotLabel = key?.endsWith('evening') ? 'Evening reading' : 'Morning reading';
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';

  return (
    <div className="c-popup">
      <div className="c-popup__bar" data-tauri-drag-region>
        <span className="c-popup__brand" data-tauri-drag-region>
          Curio<span style={{ color: 'var(--c-accent)' }}>.</span>
        </span>
        <span className="font-sans text-[12px] text-subtle" data-tauri-drag-region>
          {article ? slotLabel : ''}
        </span>
        <div className="flex items-center gap-1">
          {state ? (
            <button
              className="c-icon-btn"
              aria-label={dark ? 'Use light theme' : 'Use dark theme'}
              onClick={() =>
                applyAppearance({
                  ...state,
                  prefs: { ...state.prefs, theme: dark ? 'light' : 'dark' },
                })
              }
            >
              {dark ? <SunIcon width={16} height={16} /> : <MoonIcon width={16} height={16} />}
            </button>
          ) : null}
          {article ? (
            <button
              className="c-icon-btn"
              aria-label="Open in the main window"
              onClick={() => act({ type: 'open-in-main', slug: article.slug })}
            >
              <ExpandIcon width={16} height={16} />
            </button>
          ) : null}
          <button
            className="c-icon-btn"
            aria-label="Close lesson window"
            onClick={() => void native.closeThisWindow()}
          >
            <CloseIcon width={16} height={16} />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto" ref={scroller}>
        <ErrorBoundary>
          {!state ? (
            <LoadingState label="Opening your lesson" />
          ) : !article ? (
            <EmptyState
              title="This lesson has moved on"
              action={
                <button
                  className="c-btn c-btn--secondary"
                  onClick={() => void native.showMain('#/')}
                >
                  Open Curio
                </button>
              }
            >
              It&rsquo;s waiting in your archive.
            </EmptyState>
          ) : (
            <ArticleView
              key={article.id}
              compact
              scroller={scroller}
              article={article}
              domainName={index.domainName(article.domain)}
              heroSrc={heroSrc(article.slug)}
              slotLabel={slotLabel}
              saved={Boolean(state.saved[article.id])}
              completed={Boolean(progress?.completedAt)}
              initialProgress={progress?.progress ?? 0}
              reflections={reflections}
              onToggleSave={() =>
                act({ type: 'save', articleId: article.id, saved: !state.saved[article.id] })
              }
              onComplete={() => act({ type: 'complete', articleId: article.id })}
              onShare={() =>
                void navigator.clipboard?.writeText(`${article.title} — ${article.teaser}`)
              }
              onReflect={async (text) => act({ type: 'reflect', articleId: article.id, text })}
              onProgress={(percent, seconds) =>
                act({ type: 'progress', articleId: article.id, percent, seconds })
              }
            />
          )}
        </ErrorBoundary>
      </div>
    </div>
  );
}
