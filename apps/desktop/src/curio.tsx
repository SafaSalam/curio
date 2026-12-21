import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  CurioStore,
  SupabaseRemote,
  createSupabase,
  supabaseConfigFrom,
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
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { EVENTS, servePopup } from './bridge';
import { catalog } from './catalog';
import { deliverDue } from './delivery';
import * as native from './platform';

export const logger = createLogger('desktop');

export const supabaseConfig = supabaseConfigFrom(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);

/** Scheduler cadence while the app runs (also driven by the native ticker). */
const TICK_MS = 30_000;

interface CurioContextValue {
  store: CurioStore | null;
  supabase: SupabaseClient | null;
  user: User | null;
  online: boolean;
  deviceId: string;
  syncNow: () => Promise<void>;
  checkDeliveries: () => Promise<void>;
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
  const [online, setOnline] = useState(() => navigator.onLine);
  const supabase = useMemo(
    () => (supabaseConfig ? createSupabase(supabaseConfig, { detectSessionInUrl: false }) : null),
    [],
  );
  const deviceId = useMemo(getDeviceId, []);

  // Open the local store (SQLite in the app, localStorage in a browser).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storage = await native.openStorage();
      const s = await CurioStore.open({
        storage,
        catalog,
        platform: 'desktop',
        deviceId,
        timezone: deviceTimeZone(),
        logger,
      });
      await s.ensureAssignments().catch((e) => logger.error('assignment failed', String(e)));
      if (!cancelled) setStore(s);
    })().catch((e) => logger.error('could not open local store', String(e)));
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  const checkDeliveries = useCallback(async () => {
    if (!store) return;
    try {
      const result = await deliverDue(store, {
        openPopup: native.openPopup,
        notify: native.notify,
      });
      if (result) logger.info('delivered', result);
    } catch (e) {
      logger.error('scheduler pass failed', String(e));
    }
  }, [store]);

  // Local scheduler: on launch, on a timer, on the native ticker (which also
  // reports wake-from-sleep), and whenever the window becomes visible.
  useEffect(() => {
    if (!store) return;
    void checkDeliveries();
    const id = window.setInterval(() => void checkDeliveries(), TICK_MS);
    const onVisible = () => document.visibilityState === 'visible' && void checkDeliveries();
    document.addEventListener('visibilitychange', onVisible);
    let off: (() => void) | undefined;
    void native
      .on<boolean>(EVENTS.tick, (woke) => {
        if (woke) logger.info('wake or clock change detected; catching up');
        void checkDeliveries();
      })
      .then((u) => (off = u));
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      off?.();
    };
  }, [store, checkDeliveries]);

  // The popup window talks to this store over events.
  useEffect(() => {
    if (!store) return;
    let stop: (() => void) | undefined;
    void servePopup(store, native.showMain).then((s) => (stop = s));
    return () => stop?.();
  }, [store]);

  // Auth state → store identity (only when Supabase is configured).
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
          .registerDevice({
            id: deviceId,
            platform: 'desktop',
            pushToken: null,
            label: desktopLabel(),
          })
          .catch(() => {});
        await store.sync();
        await store.ensureAssignments();
      } else if (store.state.mode === 'account') {
        await store.signOut();
        await store.ensureAssignments();
      }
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

  // Periodic sync with backoff; resync when the network returns.
  useEffect(() => {
    if (!store) return;
    let timer: number | undefined;
    const schedule = () => {
      timer = window.setTimeout(
        async () => {
          if (navigator.onLine && store.state.mode === 'account') await store.sync();
          schedule();
        },
        Math.max(30_000, store.nextSyncDelayMs()),
      );
    };
    schedule();
    const onOnline = () => {
      setOnline(true);
      void syncNow();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [store, syncNow]);

  // Theme and motion preferences.
  const state = useStoreState(store);
  useEffect(() => {
    if (state) applyAppearance(state);
  }, [state]);

  useEffect(() => native.interceptExternalLinks(), []);

  const value = useMemo(
    () => ({ store, supabase, user, online, deviceId, syncNow, checkDeliveries }),
    [store, supabase, user, online, deviceId, syncNow, checkDeliveries],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function applyAppearance(state: LocalState) {
  const root = document.documentElement;
  if (state.prefs.theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', state.prefs.theme);
  root.setAttribute('data-reduce-motion', String(state.prefs.reduceMotion));
}

export function useCurio(): CurioContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCurio must be used inside <CurioProvider>');
  return v;
}

const noop = () => () => {};
export function useStoreState(store: CurioStore | null): LocalState | null {
  return useSyncExternalStore(
    store ? (cb) => store.subscribe(cb) : noop,
    () => store?.state ?? null,
  );
}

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

function desktopLabel(): string {
  const ua = navigator.userAgent;
  const os = /Mac OS X/.test(ua)
    ? 'macOS'
    : /Windows/.test(ua)
      ? 'Windows'
      : /Linux/.test(ua)
        ? 'Linux'
        : 'desktop';
  return `Curio for ${os}`;
}
