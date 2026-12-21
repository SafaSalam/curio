import { ArrowLeftIcon, ArticleView, EmptyState } from '@curio/ui';
import { useEffect, useMemo, useState } from 'react';
import { heroSrc, index } from '../catalog';
import { useCurio, useStoreState } from '../curio';

/** Public link for sharing; set VITE_SITE_URL to the deployed web app. */
const siteUrl = (import.meta.env.VITE_SITE_URL ?? '').replace(/\/$/, '');

export function ReaderView({ slug }: { slug: string }) {
  const article = index.bySlug.get(slug);
  const { store } = useCurio();
  const state = useStoreState(store);
  const [toast, setToast] = useState<string | null>(null);

  const assignmentKey = useMemo(() => {
    if (!state || !article) return null;
    return (
      Object.entries(state.assignments).find(([, a]) => a.articleId === article.id)?.[0] ?? null
    );
  }, [state, article]);

  useEffect(() => {
    if (store && assignmentKey) void store.setReadingStatus(assignmentKey, 'opened');
  }, [store, assignmentKey]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  if (!article) {
    return (
      <div className="page pt-10">
        <EmptyState
          title="Lesson not found"
          action={
            <a href="#/" className="c-btn c-btn--primary no-underline">
              Back to today
            </a>
          }
        >
          This lesson isn&rsquo;t in this version of Curio&rsquo;s library.
        </EmptyState>
      </div>
    );
  }

  const progress = state?.progress[article.id];
  const share = async () => {
    const text = siteUrl
      ? `${article.title} — ${siteUrl}/read/${article.slug}`
      : `${article.title} — ${article.teaser}`;
    try {
      await navigator.clipboard.writeText(text);
      setToast(siteUrl ? 'Link copied to clipboard' : 'Title and summary copied to clipboard');
    } catch {
      setToast('Could not reach the clipboard');
    }
  };

  return (
    <>
      <div className="page pt-5">
        <a href="#/" className="c-btn c-btn--ghost c-btn--small no-underline">
          <ArrowLeftIcon /> Today
        </a>
      </div>
      <ArticleView
        article={article}
        domainName={index.domainName(article.domain)}
        heroSrc={heroSrc(article.slug)}
        slotLabel={
          assignmentKey
            ? assignmentKey.endsWith('morning')
              ? 'Morning reading'
              : 'Evening reading'
            : null
        }
        saved={Boolean(state?.saved[article.id])}
        completed={Boolean(progress?.completedAt)}
        initialProgress={progress?.progress ?? 0}
        reflections={state?.reflections.filter((r) => r.articleId === article.id) ?? []}
        onToggleSave={() =>
          store
            ?.setSaved(article.id, !store.isSaved(article.id))
            .then(() =>
              setToast(
                store.isSaved(article.id) ? 'Saved to your library' : 'Removed from your library',
              ),
            )
        }
        onComplete={() =>
          store
            ?.complete(article.id)
            .then(() => setToast('Lesson complete — a new star in your constellation'))
        }
        onShare={share}
        onReflect={async (text) => {
          if (!store) throw new Error('Still loading');
          await store.addReflection(article.id, text);
        }}
        onProgress={(p, s) => void store?.recordProgress(article.id, p, s)}
      />
      <div aria-live="polite" className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30">
        {toast ? <div className="c-alert c-alert--success shadow-lg">{toast}</div> : null}
      </div>
    </>
  );
}
