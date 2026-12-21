import './polyfills';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { CatalogIndex, type Catalog } from '@curio/content';
import raw from '@curio/content/catalog.json';
import {
  CurioStore,
  SupabaseRemote,
  WebStorage,
  createSupabase,
  supabaseConfigFrom,
  type LocalState,
  type StorageAdapter,
} from '@curio/database';
import { deviceTimeZone } from '@curio/scheduling';
import { createLogger, uuid } from '@curio/utils';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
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
import { AppState, Platform } from 'react-native';
import { authStorage } from './auth-storage';
import * as notify from './notifications';
import { planNotifications, slugFromUrl } from './notify-plan';
import { openSqliteStorage } from './storage';

export const catalog = raw as unknown as Catalog;
export const index = new CatalogIndex(catalog);
export const logger = createLogger('mobile');
export const supabaseConfig = supabaseConfigFrom(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);
export const siteUrl = (process.env.EXPO_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');

const NOTIFY_KEY = 'curio.mobile.notifications';
const DEVICE_KEY = 'curio.deviceId';

interface CurioContextValue {
  store: CurioStore | null;
  supabase: SupabaseClient | null;
  user: User | null;
  /** Lesson notifications on this device (needs OS permission too). */
  notificationsOn: boolean;
  permission: notify.Permission;
  setNotificationsOn: (on: boolean) => Promise<notify.Permission>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<CurioContextValue | null>(null);

async function deviceIdFrom(storage: StorageAdapter): Promise<string> {
  const existing = await storage.getItem(DEVICE_KEY);
  if (existing) return existing;
  const id = uuid();
  await storage.setItem(DEVICE_KEY, id);
  return id;
}

export function CurioProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<CurioStore | null>(null);
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [notificationsOn, setOn] = useState(false);
  const [permission, setPermission] = useState<notify.Permission>('undetermined');
  const storageRef = useRef<StorageAdapter | null>(null);
  const deviceRef = useRef<string>('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storage = Platform.OS === 'web' ? new WebStorage() : await openSqliteStorage();
      storageRef.current = storage;
      deviceRef.current = await deviceIdFrom(storage);
      const s = await CurioStore.open({
        storage,
        catalog,
        platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
        deviceId: deviceRef.current,
        timezone: deviceTimeZone(),
        logger,
      });
      await s.ensureAssignments().catch((e) => logger.error('assignment failed', String(e)));
      setOn((await storage.getItem(NOTIFY_KEY)) === '1');
      setPermission(await notify.permission());
      if (supabaseConfig)
        setSupabase(
          createSupabase(supabaseConfig, {
            storage: await authStorage(),
            detectSessionInUrl: Platform.OS === 'web',
          }),
        );
      if (!cancelled) setStore(s);
    })().catch((e) => logger.error('could not open local store', String(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  /** Brings everything up to date: assignments, archive, sync, OS notifications. */
  const refresh = useCallback(async () => {
    if (!store) return;
    try {
      await store.ensureAssignments();
      // Lessons whose time has passed were announced by the OS; record them (missed ones go to the archive).
      const due = await store.runScheduler();
      if (due)
        await store.markDelivery(
          due.key,
          notificationsOn ? 'notification' : 'failed',
          notificationsOn ? null : 'notifications off',
        );
      if (store.state.mode === 'account') await store.sync();
      const perm = await notify.permission();
      setPermission(perm);
      if (notificationsOn && perm === 'granted')
        await notify.applyPlan(planNotifications(store.state, index, new Date()));
      else await notify.cancelAll();
    } catch (e) {
      logger.error('refresh failed', String(e));
    }
  }, [store, notificationsOn]);

  // Refresh on launch, on return to the foreground, and when lessons change.
  useEffect(() => {
    if (!store) return;
    void refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    return () => sub.remove();
  }, [store, refresh]);

  const assignmentsSignature = useStoreSignature(store);
  useEffect(() => {
    if (!store || !notificationsOn || permission !== 'granted') return;
    void notify
      .applyPlan(planNotifications(store.state, index, new Date()))
      .catch((e) => logger.error('schedule failed', String(e)));
  }, [store, notificationsOn, permission, assignmentsSignature]);

  // Tapping a lesson notification opens the reader (also on cold start).
  useEffect(() => {
    if (!store || !notify.supported) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data as
        { url?: unknown; key?: unknown } | undefined;
      const slug = slugFromUrl(data?.url);
      if (!slug) return;
      if (typeof data?.key === 'string' && store.state.assignments[data.key])
        void store.markDelivery(data.key, 'opened', 'notification tapped');
      router.push(`/read/${slug}`);
    };
    void Notifications.getLastNotificationResponseAsync().then(open);
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    const received = Notifications.addNotificationReceivedListener((n) => {
      const key = (n.request.content.data as { key?: unknown } | undefined)?.key;
      if (typeof key === 'string' && store.state.assignments[key])
        void store.markDelivery(key, 'notification');
    });
    return () => {
      tapped.remove();
      received.remove();
    };
  }, [store]);

  // Auth → store identity.
  useEffect(() => {
    if (!supabase || !store) return;
    const apply = async (u: User | null) => {
      setUser(u);
      if (u) {
        const remote = new SupabaseRemote(supabase, u.id);
        if (store.state.userId !== u.id || store.state.mode !== 'account')
          await store.signIn(u.id, u.email ?? null, remote);
        else store.attachRemote(remote);
        const platform = Platform.OS === 'ios' ? 'ios' : 'android';
        remote
          .registerDevice({
            id: deviceRef.current,
            platform,
            pushToken: null,
            label: `Curio for ${platform === 'ios' ? 'iOS' : 'Android'}`,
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
    // Keep the session fresh only while the app is in the foreground.
    const sub = AppState.addEventListener('change', (s) =>
      s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
    );
    return () => {
      data.subscription.unsubscribe();
      sub.remove();
    };
  }, [supabase, store]);

  const setNotificationsOn = useCallback(async (on: boolean) => {
    let perm = await notify.permission();
    if (on && perm !== 'granted') perm = await notify.requestPermission();
    setPermission(perm);
    const enabled = on && perm === 'granted';
    setOn(enabled);
    await storageRef.current?.setItem(NOTIFY_KEY, enabled ? '1' : '0');
    if (!enabled) await notify.cancelAll();
    return perm;
  }, []);

  const value = useMemo(
    () => ({ store, supabase, user, notificationsOn, permission, setNotificationsOn, refresh }),
    [store, supabase, user, notificationsOn, permission, setNotificationsOn, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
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

/** Changes when anything that affects scheduled notifications changes. */
function useStoreSignature(store: CurioStore | null): string {
  const state = useStoreState(store);
  if (!state) return '';
  return Object.entries(state.assignments)
    .map(
      ([k, a]) =>
        `${k}=${a.articleId}@${a.scheduledFor}:${a.status}:${state.deliveries[k]?.outcome ?? ''}`,
    )
    .sort()
    .join('|');
}

export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
