'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArticleView, ArrowLeftIcon } from '@curio/ui';
import { heroSrc, index } from '@/lib/catalog';
import { absoluteUrl } from '@/lib/config';
import { useCurio, useStoreState } from '@/lib/curio';

export function Reader({ slug }: { slug: string }) {
  const article = index.bySlug.get(slug)!;
  const { store } = useCurio();
  const state = useStoreState(store);
  const [toast, setToast] = useState<string | null>(null);

  const assignmentKey = useMemo(() => {
    if (!state) return null;
    const hit = Object.entries(state.assignments).find(([, a]) => a.articleId === article.id);
    return hit?.[0] ?? null;
  }, [state, article.id]);

  // Opening a scheduled lesson marks it opened (once).
  useEffect(() => {
    if (store && assignmentKey) void store.setReadingStatus(assignmentKey, 'opened');
  }, [store, assignmentKey]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const progress = state?.progress[article.id];
  const slotLabel = assignmentKey
    ? assignmentKey.endsWith('morning')
      ? 'Morning reading'
      : 'Evening reading'
    : null;

  const share = async () => {
    const url = absoluteUrl(`/read/${slug}`);
    try {
      if (navigator.share) {
        await navigator.share({ title: article.title, text: article.teaser, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast('Link copied to clipboard');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError')
        setToast('Could not share — copy the address bar instead');
    }
  };

  return (
    <>
      <div className="page pt-6">
        <Link href="/" className="c-btn c-btn--ghost c-btn--small no-underline">
          <ArrowLeftIcon /> Today
        </Link>
      </div>
      <ArticleView
        article={article}
        domainName={index.domainName(article.domain)}
        heroSrc={heroSrc(article.slug)}
        slotLabel={slotLabel}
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
