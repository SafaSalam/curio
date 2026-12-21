'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Tracks how far the reader has scrolled through an element and how long
 * they've actively spent reading (tab visible + recent interaction).
 * Calls `onReport(percent, secondsSinceLastReport)` at most every `everyMs`.
 */
export function useReadingTracker(
  ref: RefObject<HTMLElement | null>,
  onReport: (percent: number, seconds: number) => void,
  { everyMs = 4000, scroller }: { everyMs?: number; scroller?: RefObject<HTMLElement | null> } = {},
): number {
  const [percent, setPercent] = useState(0);
  const last = useRef({
    percent: 0,
    reportedAt: Date.now(),
    activeMs: 0,
    lastTick: Date.now(),
    lastInput: Date.now(),
  });
  const report = useRef(onReport);
  report.current = onReport;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const container = scroller?.current ?? null;
    const compute = () => {
      const rect = el.getBoundingClientRect();
      const viewport = container ? container.clientHeight : window.innerHeight;
      const top = container ? rect.top - container.getBoundingClientRect().top : rect.top;
      const total = rect.height - viewport * 0.6;
      const seen = Math.min(Math.max(-top + viewport * 0.4, 0), Math.max(total, 1));
      const p = total <= 0 ? 100 : Math.round((seen / total) * 100);
      setPercent(p);
      last.current.lastInput = Date.now();
      return p;
    };
    const tick = () => {
      const s = last.current;
      const now = Date.now();
      const active = typeof document === 'undefined' || document.visibilityState === 'visible';
      if (active && now - s.lastInput < 60_000) s.activeMs += now - s.lastTick;
      s.lastTick = now;
      if (now - s.reportedAt >= everyMs) {
        const p = compute();
        const seconds = Math.round(s.activeMs / 1000);
        if (p > s.percent || seconds > 0) {
          report.current(Math.max(p, s.percent), seconds);
          s.percent = Math.max(p, s.percent);
          s.activeMs = 0;
        }
        s.reportedAt = now;
      }
    };
    const target: HTMLElement | Window = container ?? window;
    const onScroll = () => compute();
    target.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onScroll);
    window.addEventListener('pointermove', onScroll, { passive: true });
    compute();
    const id = window.setInterval(tick, 1000);
    const flush = () => {
      const s = last.current;
      const seconds = Math.round(s.activeMs / 1000);
      if (seconds > 0 || s.percent > 0) report.current(s.percent, seconds);
      s.activeMs = 0;
    };
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      window.clearInterval(id);
      target.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onScroll);
      window.removeEventListener('pointermove', onScroll);
      window.removeEventListener('pagehide', flush);
    };
  }, [ref, scroller, everyMs]);

  return percent;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}
