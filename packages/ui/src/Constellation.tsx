'use client';

import type { Constellation as Model, StarNode } from '@curio/content';
import { CONSTELLATION_CANVAS } from '@curio/content';
import { domainColors } from '@curio/design-tokens';
import { useMemo, useState } from 'react';

export interface ConstellationProps {
  model: Model;
  compact?: boolean;
  onSelect?: (node: StarNode | null) => void;
  selectedId?: string | null;
  reducedMotion?: boolean;
  title?: string;
}

/** Night-sky star map of topics explored. Keyboard navigable; every star is a button. */
export function ConstellationMap({
  model,
  compact,
  onSelect,
  selectedId,
  reducedMotion,
  title = 'Your knowledge constellation',
}: ConstellationProps) {
  const [hover, setHover] = useState<string | null>(null);
  const byId = useMemo(() => new Map(model.nodes.map((n) => [n.id, n])), [model.nodes]);
  const bg = useMemo(() => backgroundStars(compact ? 60 : 140), [compact]);
  const { w, h } = CONSTELLATION_CANVAS;
  const active = hover ?? selectedId ?? null;

  return (
    <div className="c-constellation">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="group"
        aria-label={`${title}: ${model.nodes.length} stars`}
      >
        <title>{title}</title>
        {bg.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill="#f6e7c1"
            opacity={s.o}
            className={!reducedMotion && i % 7 === 0 ? 'c-twinkle' : undefined}
          />
        ))}
        {model.edges.map((e, i) => {
          const a = byId.get(e.from);
          const b = byId.get(e.to);
          if (!a || !b) return null;
          const lit = active && (active === a.id || active === b.id);
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={e.kind === 'relation' ? '#bfead8' : '#f6e7c1'}
              strokeOpacity={lit ? 0.9 : e.kind === 'relation' ? 0.45 : 0.22}
              strokeWidth={e.kind === 'relation' ? 1.4 : 1}
              strokeDasharray={e.kind === 'relation' ? '4 5' : undefined}
            >
              {e.label ? <title>{`${a.label} — ${e.label} → ${b.label}`}</title> : null}
            </line>
          );
        })}
        {model.nodes.map((n) => {
          const color = domainColors[n.domain] ?? '#f6e7c1';
          const r = n.kind === 'domain' ? 7 + Math.min(n.weight, 8) : 3.5 + Math.min(n.weight, 4);
          const isSel = n.id === selectedId;
          return (
            <g
              key={n.id}
              className="c-star"
              role="button"
              tabIndex={onSelect ? 0 : -1}
              aria-pressed={isSel}
              aria-label={`${n.label}${n.kind === 'domain' ? ' (domain)' : ''}: ${n.weight} lesson${n.weight === 1 ? '' : 's'}`}
              onMouseEnter={() => setHover(n.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(n.id)}
              onBlur={() => setHover(null)}
              onClick={() => onSelect?.(isSel ? null : n)}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onSelect?.(isSel ? null : n);
                }
              }}
            >
              <circle
                className="c-star__halo"
                cx={n.x}
                cy={n.y}
                r={r + 8}
                fill={color}
                opacity={isSel || active === n.id ? 0.35 : 0.12}
              />
              <circle
                cx={n.x}
                cy={n.y}
                r={r}
                fill={n.kind === 'domain' ? '#f6e7c1' : color}
                stroke="#f6e7c1"
                strokeWidth={n.kind === 'domain' ? 0 : 1}
              />
              {!compact || n.kind === 'domain' ? (
                <text
                  className={`c-star__label${n.kind === 'domain' ? ' c-star__label--domain' : ''}`}
                  x={n.x}
                  y={n.y - r - 8}
                  textAnchor="middle"
                >
                  {n.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      {model.nodes.length === 0 ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
            padding: 24,
            fontFamily: 'var(--font-sans)',
            fontSize: 14,
            color: '#e8dcc8',
          }}
        >
          <p style={{ margin: 0, maxWidth: 320 }}>
            Finish your first lesson and its star will appear here.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function backgroundStars(n: number) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const { w, h } = CONSTELLATION_CANVAS;
  return Array.from({ length: n }, () => ({
    x: rnd() * w,
    y: rnd() * h,
    r: 0.4 + rnd() * 1.1,
    o: 0.15 + rnd() * 0.45,
  }));
}
