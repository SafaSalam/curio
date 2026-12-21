'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CloudOffIcon, MoonIcon, SunIcon, Wordmark } from '@curio/ui';
import { useSyncExternalStore } from 'react';
import { useCurio, useStoreState } from '@/lib/curio';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeToScheme(onChange: () => void): () => void {
  const mq = window.matchMedia?.(DARK_QUERY);
  mq?.addEventListener('change', onChange);
  return () => mq?.removeEventListener('change', onChange);
}

/** The OS colour scheme; `false` on the server and during hydration so markup matches. */
function usePrefersDark(): boolean {
  return useSyncExternalStore(
    subscribeToScheme,
    () => window.matchMedia?.(DARK_QUERY).matches ?? false,
    () => false,
  );
}

const NAV = [
  { href: '/', label: 'Today' },
  { href: '/library', label: 'Library' },
  { href: '/constellation', label: 'Constellation' },
  { href: '/settings', label: 'Settings' },
];

export function SiteHeader() {
  const path = usePathname();
  const { store, user, online, supabase } = useCurio();
  const state = useStoreState(store);
  const theme = state?.prefs.theme ?? 'system';
  const systemDark = usePrefersDark();
  const isDark = theme === 'dark' || (theme === 'system' && systemDark);

  return (
    <header className="border-b border-rule bg-paper/90 backdrop-blur sticky top-0 z-20">
      <a href="#main" className="c-skip-link">
        Skip to content
      </a>
      <div className="page flex items-center justify-between gap-4 h-16">
        <Link href="/" aria-label="Curio home" className="no-underline">
          <Wordmark />
        </Link>
        <nav
          aria-label="Primary"
          className="site-nav hidden sm:flex items-center gap-6 font-sans text-[14px]"
        >
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={
                (n.href === '/' ? path === '/' : path.startsWith(n.href)) ? 'page' : undefined
              }
              className="text-muted no-underline border-b-2 border-transparent py-5 hover:text-ink"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 font-sans text-[13px]">
          {!online ? (
            <span
              className="c-badge"
              role="status"
              title="You're offline. Changes are saved on this device and will sync later."
            >
              <CloudOffIcon width={14} height={14} /> Offline
            </span>
          ) : state && state.outbox.length > 0 && state.mode === 'account' ? (
            <span className="c-badge" role="status">
              Syncing…
            </span>
          ) : null}
          <button
            className="c-icon-btn"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => store?.updatePrefs({ theme: isDark ? 'light' : 'dark' })}
          >
            {isDark ? <SunIcon /> : <MoonIcon />}
          </button>
          {supabase ? (
            user ? (
              <Link
                href="/settings#account"
                className="c-btn c-btn--ghost c-btn--small no-underline"
                aria-label="Account settings"
              >
                {state?.prefs.displayName ?? user.email?.split('@')[0] ?? 'Account'}
              </Link>
            ) : (
              <Link
                href="/auth/signin"
                className="c-btn c-btn--secondary c-btn--small no-underline"
              >
                Sign in
              </Link>
            )
          ) : null}
        </div>
      </div>
      <nav
        aria-label="Primary mobile"
        className="site-nav sm:hidden page flex gap-5 font-sans text-[14px] overflow-x-auto"
      >
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={
              (n.href === '/' ? path === '/' : path.startsWith(n.href)) ? 'page' : undefined
            }
            className="text-muted no-underline border-b-2 border-transparent py-2"
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="page w-full box-border font-sans text-[13px] text-subtle py-10 border-t border-rule flex flex-wrap justify-between gap-4">
      <span>Curio — two lessons a day. No feeds, no streaks, no algorithmic bubble.</span>
      <span>Cover art is generative. Every lesson lists its sources.</span>
    </footer>
  );
}
