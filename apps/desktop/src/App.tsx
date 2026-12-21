import { CloudOffIcon, ErrorBoundary, MoonIcon, SunIcon, Wordmark } from '@curio/ui';
import { useEffect, useSyncExternalStore } from 'react';
import { CurioProvider, useCurio, useStoreState } from './curio';
import { EVENTS } from './bridge';
import { on } from './platform';
import { navigate, useRoute, type Route } from './router';
import { ConstellationView } from './views/Constellation';
import { LibraryView } from './views/Library';
import { ReaderView } from './views/Reader';
import { SettingsView } from './views/Settings';
import { TodayView } from './views/Today';
import { WelcomeView } from './views/Welcome';

const NAV: { href: string; label: string; match: Route['name'][] }[] = [
  { href: '#/', label: 'Today', match: ['today', 'read'] },
  { href: '#/library', label: 'Library', match: ['library'] },
  { href: '#/constellation', label: 'Constellation', match: ['constellation'] },
  { href: '#/settings', label: 'Settings', match: ['settings', 'welcome'] },
];

const DARK = '(prefers-color-scheme: dark)';
function usePrefersDark(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DARK);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(DARK).matches,
  );
}

function Header({ route }: { route: Route }) {
  const { store, online } = useCurio();
  const state = useStoreState(store);
  const systemDark = usePrefersDark();
  const theme = state?.prefs.theme ?? 'system';
  const isDark = theme === 'dark' || (theme === 'system' && systemDark);
  return (
    <header className="border-b border-rule bg-paper/90 backdrop-blur sticky top-0 z-20">
      <a
        href="#main"
        className="c-skip-link"
        onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}
      >
        Skip to content
      </a>
      <div className="page flex items-center justify-between gap-4 h-14">
        <a href="#/" aria-label="Curio home" className="no-underline">
          <Wordmark size={24} />
        </a>
        <nav aria-label="Primary" className="app-nav flex items-center gap-6 font-sans text-[14px]">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              aria-current={n.match.includes(route.name) ? 'page' : undefined}
              className="text-muted no-underline border-b-2 border-transparent py-4 hover:text-ink"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2 font-sans text-[13px]">
          {!online ? (
            <span
              className="c-badge"
              role="status"
              title="You're offline. Changes are saved on this computer and sync later."
            >
              <CloudOffIcon width={14} height={14} /> Offline
            </span>
          ) : null}
          <button
            className="c-icon-btn"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => store?.updatePrefs({ theme: isDark ? 'light' : 'dark' })}
          >
            {isDark ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'read':
      return <ReaderView key={route.slug} slug={route.slug} />;
    case 'library':
      return <LibraryView tab={route.tab} />;
    case 'constellation':
      return <ConstellationView />;
    case 'settings':
      return <SettingsView />;
    case 'welcome':
      return <WelcomeView />;
    default:
      return <TodayView />;
  }
}

export function MainApp() {
  const route = useRoute();
  // The tray menu and the popup ask the main window to show a route.
  useEffect(() => {
    let off: (() => void) | undefined;
    void on<string>(
      EVENTS.navigate,
      (to) => typeof to === 'string' && to.startsWith('#/') && navigate(to),
    ).then((u) => (off = u));
    return () => off?.();
  }, []);
  return (
    <CurioProvider>
      <Header route={route} />
      <ErrorBoundary>
        <main id="main" tabIndex={-1} className="outline-none">
          <Screen route={route} />
        </main>
      </ErrorBoundary>
    </CurioProvider>
  );
}
