'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { buildConstellation, type StarNode } from '@curio/content';
import { CheckIcon, ConstellationMap, LoadingState } from '@curio/ui';
import { catalog, index } from '@/lib/catalog';
import { useCurio, useStoreState } from '@/lib/curio';

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function ConstellationPage() {
  const { store } = useCurio();
  const state = useStoreState(store);
  const [selected, setSelected] = useState<StarNode | null>(null);
  const model = useMemo(
    () => (store && state ? buildConstellation(catalog, store.completedIds()) : null),
    [store, state],
  );
  if (!model || !state)
    return (
      <div className="page">
        <LoadingState />
      </div>
    );

  const related = selected
    ? model.edges
        .filter((e) => e.kind === 'relation' && (e.from === selected.id || e.to === selected.id))
        .map((e) => {
          const other = model.nodes.find((n) => n.id === (e.from === selected.id ? e.to : e.from))!;
          return { other, label: e.label, outgoing: e.from === selected.id };
        })
    : [];

  return (
    <div
      style={{ background: 'linear-gradient(#0a1120, #0f1a2e)', color: '#f1e8da' }}
      className="full-bleed pb-16"
    >
      <div className="page pt-10">
        <p className="c-kicker" style={{ color: '#bfead8' }}>
          Knowledge constellation
        </p>
        <h1 className="page-title mt-2" style={{ color: '#f6e7c1' }}>
          Your Star Archive
        </h1>
        <p
          className="font-serif italic text-[19px] mt-3 max-w-[640px]"
          style={{ color: '#d9ccb8' }}
        >
          Each finished lesson lights the ideas it touched. Dashed lines are real connections
          between topics — never random ones.
        </p>
        <div className="grid gap-8 lg:grid-cols-[1fr_320px] mt-8">
          <div>
            <ConstellationMap
              model={model}
              onSelect={setSelected}
              selectedId={selected?.id}
              reducedMotion={state.prefs.reduceMotion}
            />
            <p className="font-sans text-[13px] mt-3" style={{ color: '#b9ab98' }}>
              {plural(model.completedCount, 'lesson')} · {plural(model.nodes.length, 'star')} ·{' '}
              {plural(model.edges.filter((e) => e.kind === 'relation').length, 'connection')} ·{' '}
              {model.domainsExplored}/{model.totalDomains} domains
            </p>
          </div>
          <aside className="flex flex-col gap-6 font-sans text-[14px]" aria-live="polite">
            <section
              className="rounded-lg p-5"
              style={{
                background: 'rgba(246,231,193,0.06)',
                border: '1px solid rgba(246,231,193,0.15)',
              }}
            >
              {selected ? (
                <>
                  <p className="c-kicker" style={{ color: '#bfead8' }}>
                    {selected.kind === 'domain' ? 'Domain' : index.domainName(selected.domain)}
                  </p>
                  <h2 className="font-serif text-[26px] mt-1 mb-3" style={{ color: '#f6e7c1' }}>
                    {selected.label}
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {selected.articleSlugs.map((s) => (
                      <li key={s}>
                        <Link href={`/read/${s}`} style={{ color: '#f5c2bd' }}>
                          {index.bySlug.get(s)?.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {related.length ? (
                    <>
                      <h3 className="mt-4 mb-2 font-semibold" style={{ color: '#e8dcc8' }}>
                        Connections
                      </h3>
                      <ul className="flex flex-col gap-1" style={{ color: '#d9ccb8' }}>
                        {related.map((r, i) => (
                          <li key={i}>
                            {r.outgoing
                              ? `${selected.label} ${r.label ?? '→'} ${r.other.label}`
                              : `${r.other.label} ${r.label ?? '→'} ${selected.label}`}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </>
              ) : (
                <p style={{ color: '#d9ccb8' }}>
                  Select a star to see the lessons behind it and how it connects to the rest of your
                  map.
                </p>
              )}
            </section>
            <section>
              <h2 className="font-serif text-[22px] mb-3" style={{ color: '#f6e7c1' }}>
                Reading milestones
              </h2>
              <ul className="flex flex-col gap-3">
                {model.milestones.map((m) => (
                  <li key={m.id}>
                    <div
                      className="flex items-center justify-between gap-2"
                      style={{ color: m.reached ? '#bfead8' : '#d9ccb8' }}
                    >
                      <span>{m.label}</span>
                      {m.reached ? (
                        <CheckIcon width={16} height={16} aria-label="reached" />
                      ) : (
                        <span>{Math.round(m.progress * 100)}%</span>
                      )}
                    </div>
                    <div
                      className="h-1 rounded mt-1"
                      style={{ background: 'rgba(246,231,193,0.12)' }}
                    >
                      <div
                        className="h-1 rounded"
                        style={{
                          width: `${m.progress * 100}%`,
                          background: m.reached ? '#bfead8' : '#efa9a4',
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
