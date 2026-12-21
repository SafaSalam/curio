'use client';

import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  CurioStore,
  SupabaseRemote,
  WebStorage,
  createSupabase,
  type LocalState,
} from '@curio/database';
import { deviceTimeZone, nextDelivery } from '@curio/scheduling';
import { createLogger, uuid } from '@curio/utils';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { catalog, index } from './catalog';
import { supabaseConfig } from './config';

export const logger = createLogger('web');

interface CurioContextValue {
  store: CurioStore | null;
  supabase: SupabaseClient | null;
  user: User | null;
  authReady: boolean;
  online: boolean;
  syncNow: () => Promise<void>;
  deviceId: string;
}

const Ctx = createContext<CurioContextValue | null>(null);

function getDeviceId(): string {
  try {
    let id = localStorage.getItem('curio.deviceId');
    if (!id) {
      id = uuid();
      localStorage.setItem('curio.deviceId', id);
    }
    return id;
  } catch {
    return uuid();
  }
}

export function CurioProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<CurioStore | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!supabaseConfig);
  const [online, setOnline] = useState(true);
  const supabase = useMemo(
    () => (supabaseConfig && typeof window !== 'undefined' ? createSupabase(supabaseConfig) : null),
    [],
  );
  const deviceId = useMemo(() => (typeof window === 'undefined' ? 'server' : getDeviceId()), []);
  const syncTimer = useRef<number | null>(null);

  // Open the local store once.
  useEffect(() => {
    let cancelled = false;
    CurioStore.open({
      storage: new WebStorage(),
      catalog,
      platform: 'web',
      deviceId,
      timezone: deviceTimeZone(),
      logger,
    })
      .then(async (s) => {
        if (cancelled) return;
        await s.ensureAssignments().catch((e) => logger.error('assignment failed', String(e)));
        setStore(s);
      })
      .catch((e) => logger.error('could not open local store', String(e)));
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  // Auth state → store identity.
  useEffect(() => {
    if (!supabase || !store) return;
    const apply = async (u: User | null) => {
      setUser(u);
      if (u) {
        const remote = new SupabaseRemote(supabase, u.id);
        if (store.state.userId !== u.id || store.state.mode !== 'account')
          await store.signIn(u.id, u.email ?? null, remote);
        else store.attachRemote(remote);
        remote
          .registerDevice({ id: deviceId, platform: 'web', pushToken: null, label: browserLabel() })
          .catch(() => {});
        await store.sync();
        await store.ensureAssignments();
      } else if (store.state.mode === 'account') {
        await store.signOut();
        await store.ensureAssignments();
      }
      setAuthReady(true);
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED')
        void apply(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase, store, deviceId]);

  const syncNow = useCallback(async () => {
    if (!store) return;
    await store.sync();
    await store.ensureAssignments();
  }, [store]);

  // Online/offline + periodic sync with backoff.
  useEffect(() => {
    if (!store) return;
    const update = () => setOnline(navigator.onLine);
    update();
    const schedule = () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
      const delay = Math.max(30_000, store.nextSyncDelayMs());
      syncTimer.current = window.setTimeout(async () => {
        if (navigator.onLine && store.state.mode === 'account') await store.sync();
        schedule();
      }, delay);
    };
    schedule();
    const onOnline = () => {
      update();
      void syncNow();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNow();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', update);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', update);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [store, syncNow]);

  // In-tab delivery: when Curio is open at a delivery time, surface it.
  useEffect(() => {
    if (!store) return;
    const tick = async () => {
      const due = await store.runScheduler();
      if (!due) return;
      const a = store.state.assignments[due.key];
      const article = a && index.byId.get(a.articleId);
      if (!article) return;
      const notify =
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        store.state.prefs.desktopNotifications;
      const delivered = await store.markDelivery(due.key, notify ? 'notification' : 'popup');
      if (delivered && notify) {
        const n = new Notification(
          `Curio · ${due.slot === 'morning' ? 'Morning' : 'Evening'} reading`,
          {
            body: `${article.title} — ${article.estimatedReadMinutes} min`,
            tag: due.key,
            icon: '/icon.svg',
          },
        );
        n.onclick = () => {
          window.focus();
          window.location.href = `/read/${article.slug}`;
        };
      }
    };
    void tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [store]);

  // Apply theme / motion prefs to <html>.
  const state = useStoreState(store);
  useEffect(() => {
    if (!state) return;
    const root = document.documentElement;
    if (state.prefs.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', state.prefs.theme);
    root.setAttribute('data-reduce-motion', String(state.prefs.reduceMotion));
    try {
      localStorage.setItem('curio.theme', state.prefs.theme);
    } catch {
      /* ignore */
    }
  }, [state]);

  const value = useMemo(
    () => ({ store, supabase, user, authReady, online, syncNow, deviceId }),
    [store, supabase, user, authReady, online, syncNow, deviceId],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCurio(): CurioContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCurio must be used inside <CurioProvider>');
  return v;
}

const noop = () => () => {};
/** Re-render on every store change. */
export function useStoreState(store: CurioStore | null): LocalState | null {
  return useSyncExternalStore(
    store ? (cb) => store.subscribe(cb) : noop,
    () => store?.state ?? null,
    () => null,
  );
}

/** Live clock for countdowns; ticks every 30s. */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useNextDelivery(state: LocalState | null, now: Date) {
  return state ? nextDelivery(now, state.prefs) : null;
}

function browserLabel(): string {
  const ua = navigator.userAgent;
  const browser = /Firefox\//.test(ua)
    ? 'Firefox'
    : /Edg\//.test(ua)
      ? 'Edge'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Mac OS X/.test(ua)
    ? 'macOS'
    : /Windows/.test(ua)
      ? 'Windows'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return `${browser}${os ? ` on ${os}` : ''}`;
}
