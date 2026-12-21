/**
 * Native capabilities, with browser fallbacks so the same UI runs (and is
 * tested) in a plain browser tab. Every Tauri import is dynamic so the
 * browser build never touches the IPC layer.
 */
import { MemoryStorage, SqliteStorage, WebStorage, type StorageAdapter } from '@curio/database';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export type WindowRole = 'main' | 'popup';

/** Which window this webview is. In a browser, `?popup=<key>` opens the popup view. */
export async function windowRole(): Promise<WindowRole> {
  if (isTauri) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    return getCurrentWindow().label === 'popup' ? 'popup' : 'main';
  }
  return new URLSearchParams(window.location.search).has('popup') ? 'popup' : 'main';
}

/** The delivery the popup was opened for. */
export function initialPopupKey(): string | null {
  const injected = (window as unknown as { __CURIO_POPUP_KEY__?: unknown }).__CURIO_POPUP_KEY__;
  if (typeof injected === 'string') return injected;
  return new URLSearchParams(window.location.search).get('popup');
}

/** Local persistence: SQLite on desktop, localStorage in a browser. */
export async function openStorage(): Promise<StorageAdapter> {
  if (!isTauri) return new WebStorage();
  try {
    const { default: Database } = await import('@tauri-apps/plugin-sql');
    const db = await Database.load('sqlite:curio.db');
    return new SqliteStorage({
      execute: (sql, params) => db.execute(sql, params),
      select: <T>(sql: string, params: unknown[]) => db.select<T[]>(sql, params),
    });
  } catch (e) {
    console.error('SQLite unavailable, using memory storage for this session', e);
    return new MemoryStorage();
  }
}

/** Opens (or refocuses) the single lesson popup. Returns false if it could not be shown. */
export async function openPopup(key: string): Promise<boolean> {
  if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_popup', { key });
    return true;
  }
  const w = window.open(
    `/?popup=${encodeURIComponent(key)}`,
    'curio-popup',
    'width=420,height=560',
  );
  return Boolean(w);
}

export async function closeThisWindow(): Promise<void> {
  if (isTauri) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().close();
  } else {
    window.close();
  }
}

/** Brings the main window forward, optionally at a route such as `#/read/slug`. */
export async function showMain(route?: string): Promise<void> {
  if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('show_main', { route: route ?? null });
  } else if (route) {
    window.opener?.location.assign(`/${route}`);
  }
}

export async function quitApp(): Promise<void> {
  if (!isTauri) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('quit_app');
}

/** True when the OS started Curio at login (it then stays in the tray). */
export async function launchedHidden(): Promise<boolean> {
  if (!isTauri) return false;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<boolean>('launched_hidden');
}

export type NotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export async function notificationPermission(): Promise<NotificationPermission> {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification');
    return (await n.isPermissionGranted()) ? 'granted' : 'default';
  }
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification');
    if (await n.isPermissionGranted()) return 'granted';
    return (await n.requestPermission()) as NotificationPermission;
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

/** Shows a native notification. Returns false when permission is missing. */
export async function notify(title: string, body: string): Promise<boolean> {
  if ((await notificationPermission()) !== 'granted') return false;
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification');
    n.sendNotification({ title, body });
    return true;
  }
  new Notification(title, { body, icon: '/icon.svg' });
  return true;
}

export const autostart = {
  supported: isTauri,
  async isEnabled(): Promise<boolean> {
    if (!isTauri) return false;
    const a = await import('@tauri-apps/plugin-autostart');
    return a.isEnabled();
  },
  async set(enabled: boolean): Promise<void> {
    if (!isTauri) return;
    const a = await import('@tauri-apps/plugin-autostart');
    if (enabled) await a.enable();
    else await a.disable();
  },
};

/** Opens a web link in the user's browser rather than inside the app window. */
export async function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

/** Routes clicks on external links to the system browser. */
export function interceptExternalLinks(): () => void {
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest?.('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') ?? '';
    if (/^https?:\/\//i.test(href)) {
      e.preventDefault();
      void openExternal(href);
    }
  };
  document.addEventListener('click', onClick);
  return () => document.removeEventListener('click', onClick);
}

type Unlisten = () => void;

/** Subscribes to a Tauri event (no-op in a browser). */
export async function on<T>(event: string, handler: (payload: T) => void): Promise<Unlisten> {
  if (!isTauri) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen<T>(event, (e) => handler(e.payload));
}

/** Sends an event to one window (no-op in a browser). */
export async function emitTo(target: WindowRole, event: string, payload?: unknown): Promise<void> {
  if (!isTauri) return;
  const { emitTo: send } = await import('@tauri-apps/api/event');
  await send(target, event, payload);
}
