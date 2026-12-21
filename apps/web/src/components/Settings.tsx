'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SupabaseRemote } from '@curio/database';
import type { Platform } from '@curio/types';
import { LoadingState, ScheduleFields, Switch } from '@curio/ui';
import { useCurio, useStoreState } from '@/lib/curio';

type DeviceRow = { id: string; platform: Platform; label: string | null; lastSeenAt: string };

export function Settings() {
  const { store, supabase, user, deviceId, syncNow, online } = useCurio();
  const state = useStoreState(store);
  const [draft, setDraft] = useState<{
    timezone: string;
    morningDeliveryTime: string;
    eveningDeliveryTime: string;
  } | null>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    'default',
  );

  useEffect(() => {
    if (state && !draft)
      setDraft({
        timezone: state.prefs.timezone,
        morningDeliveryTime: state.prefs.morningDeliveryTime,
        eveningDeliveryTime: state.prefs.eveningDeliveryTime,
      });
  }, [state, draft]);
  useEffect(() => {
    setNotifPermission(
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
    );
  }, []);
  useEffect(() => {
    if (!supabase || !user) return setDevices(null);
    new SupabaseRemote(supabase, user.id)
      .listDevices()
      .then(setDevices)
      .catch(() => setDevices([]));
  }, [supabase, user]);

  if (!store || !state || !draft)
    return (
      <div className="page">
        <LoadingState />
      </div>
    );
  const prefs = state.prefs;

  const saveSchedule = async () => {
    try {
      await store.updatePrefs(draft);
      setStatus({
        kind: 'ok',
        text: 'Delivery schedule updated. Upcoming lessons were rescheduled.',
      });
      void syncNow();
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : 'Could not save' });
    }
  };
  const dirty =
    draft.timezone !== prefs.timezone ||
    draft.morningDeliveryTime !== prefs.morningDeliveryTime ||
    draft.eveningDeliveryTime !== prefs.eveningDeliveryTime;

  const toggleBrowserNotifications = async (on: boolean) => {
    if (on && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      const p = await Notification.requestPermission();
      setNotifPermission(p);
      if (p !== 'granted') {
        setStatus({
          kind: 'error',
          text: 'Notifications are blocked in your browser settings. Lessons will still appear on your dashboard.',
        });
        return store.updatePrefs({ desktopNotifications: false });
      }
    }
    await store.updatePrefs({ desktopNotifications: on });
  };

  return (
    <div className="page pt-10 max-w-[820px]">
      <p className="c-kicker">Settings</p>
      <h1 className="page-title mt-2">Reader Preferences</h1>
      <p className="c-dek mt-3 text-[19px]">
        Shape when Curio arrives and how it looks. Topics stay a surprise.
      </p>
      {status ? (
        <div
          role="status"
          className={`c-alert mt-6 ${status.kind === 'error' ? 'c-alert--error' : 'c-alert--success'}`}
        >
          {status.text}
        </div>
      ) : null}

      <section className="mt-10" aria-labelledby="appearance">
        <h2 id="appearance" className="section-title border-b border-rule pb-3">
          Appearance
        </h2>
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Theme</div>
            <div className="settings-row__help">
              Paper by day, ink by night — or follow your system.
            </div>
          </div>
          <div className="flex gap-2" role="group" aria-label="Theme">
            {(['system', 'light', 'dark'] as const).map((t) => (
              <button
                key={t}
                className="c-chip"
                aria-pressed={prefs.theme === t}
                onClick={() => store.updatePrefs({ theme: t })}
              >
                {t[0]!.toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row__label" id="rm-label">
              Reduce motion
            </div>
            <div className="settings-row__help">Turns off twinkling stars and transitions.</div>
          </div>
          <Switch
            label="Reduce motion"
            checked={prefs.reduceMotion}
            onChange={(v) => store.updatePrefs({ reduceMotion: v })}
          />
        </div>
      </section>

      <section className="mt-10" aria-labelledby="delivery">
        <h2 id="delivery" className="section-title border-b border-rule pb-3">
          Delivery
        </h2>
        <div className="py-5">
          <ScheduleFields value={draft} onChange={(p) => setDraft({ ...draft, ...p })} />
          <div className="mt-4 flex gap-3">
            <button
              className="c-btn c-btn--primary"
              disabled={!dirty || draft.morningDeliveryTime >= draft.eveningDeliveryTime}
              onClick={saveSchedule}
            >
              Save schedule
            </button>
            {dirty ? (
              <button
                className="c-btn c-btn--ghost"
                onClick={() =>
                  setDraft({
                    timezone: prefs.timezone,
                    morningDeliveryTime: prefs.morningDeliveryTime,
                    eveningDeliveryTime: prefs.eveningDeliveryTime,
                  })
                }
              >
                Discard
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="notifications">
        <h2 id="notifications" className="section-title border-b border-rule pb-3">
          Notifications
        </h2>
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Browser notifications</div>
            <div className="settings-row__help">
              {notifPermission === 'unsupported'
                ? 'Not supported in this browser.'
                : notifPermission === 'denied'
                  ? 'Blocked in your browser settings.'
                  : 'While a Curio tab is open. For reliable delivery use the desktop or mobile app.'}
            </div>
          </div>
          <Switch
            label="Browser notifications"
            checked={prefs.desktopNotifications && notifPermission === 'granted'}
            disabled={notifPermission === 'unsupported'}
            onChange={toggleBrowserNotifications}
          />
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Desktop lesson window</div>
            <div className="settings-row__help">
              The desktop app opens a small reading window at delivery time. Syncs to your other
              devices.
            </div>
          </div>
          <Switch
            label="Desktop lesson window"
            checked={prefs.popupDelivery}
            onChange={(v) => store.updatePrefs({ popupDelivery: v })}
          />
        </div>
      </section>

      <section className="mt-10" aria-labelledby="account" id="account">
        <h2 id="account" className="section-title border-b border-rule pb-3">
          Account &amp; devices
        </h2>
        {!supabase ? (
          <p className="font-sans text-[15px] text-muted py-5">
            This deployment runs in guest mode — your reading lives on this device. Add Supabase
            keys (see README) to enable accounts and sync.
          </p>
        ) : !user ? (
          <div className="settings-row">
            <div>
              <div className="settings-row__label">You&rsquo;re reading as a guest</div>
              <div className="settings-row__help">
                Create an account to sync lessons, progress and your library across devices. Your
                guest history comes with you.
              </div>
            </div>
            <div className="flex gap-2">
              <Link href="/auth/signup" className="c-btn c-btn--primary no-underline">
                Create account
              </Link>
              <Link href="/auth/signin" className="c-btn c-btn--secondary no-underline">
                Sign in
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="settings-row">
              <div>
                <div className="settings-row__label">{user.email}</div>
                <div className="settings-row__help">
                  {online
                    ? state.outbox.length
                      ? `${state.outbox.length} change(s) waiting to sync`
                      : `Synced${state.sync.lastPulledAt ? ` ${new Date(state.sync.lastPulledAt).toLocaleTimeString()}` : ''}`
                    : 'Offline — changes will sync when you reconnect'}
                  {state.sync.lastError && state.outbox.length
                    ? ` · last error: ${state.sync.lastError}`
                    : ''}
                </div>
              </div>
              <div className="flex gap-2 flex-wrap justify-end">
                <button className="c-btn c-btn--secondary c-btn--small" onClick={() => syncNow()}>
                  Sync now
                </button>
                <Link
                  className="c-btn c-btn--ghost c-btn--small no-underline"
                  href="/auth/update-password"
                >
                  Change password
                </Link>
                <button
                  className="c-btn c-btn--ghost c-btn--small"
                  onClick={() => supabase.auth.signOut()}
                >
                  Sign out
                </button>
              </div>
            </div>
            <div className="py-5">
              <div className="settings-row__label mb-2">Connected devices</div>
              {devices === null ? (
                <p className="c-meta">Loading…</p>
              ) : devices.length === 0 ? (
                <p className="c-meta">No devices registered yet.</p>
              ) : (
                <ul className="font-sans text-[14px] divide-y divide-[var(--c-rule)] panel px-4">
                  {devices.map((d) => (
                    <li key={d.id} className="py-3 flex justify-between gap-4">
                      <span>
                        {d.label ?? d.platform} <span className="text-subtle">· {d.platform}</span>
                        {d.id === deviceId ? (
                          <span className="c-badge c-badge--accent ml-2">This device</span>
                        ) : null}
                      </span>
                      <span className="text-subtle">
                        Last seen {new Date(d.lastSeenAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <DeleteAccount
              onDeleted={() =>
                setStatus({
                  kind: 'ok',
                  text: 'Your account and its data were deleted. You are reading as a guest on this device.',
                })
              }
            />
          </>
        )}
      </section>

      <section className="mt-10" aria-labelledby="profile">
        <h2 id="profile" className="section-title border-b border-rule pb-3">
          Profile
        </h2>
        <div className="py-5 max-w-[420px]">
          <label className="c-label" htmlFor="display-name">
            Display name (optional)
          </label>
          <input
            id="display-name"
            className="c-input"
            maxLength={80}
            defaultValue={prefs.displayName ?? ''}
            onBlur={(e) => store.updatePrefs({ displayName: e.target.value.trim() || null })}
          />
        </div>
      </section>
    </div>
  );
}

const CONFIRM = 'DELETE MY ACCOUNT';

/** Permanently deletes the account through a server-side function (the client never holds admin keys). */
function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const { supabase } = useCurio();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!supabase) return null;

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.functions.invoke('delete-account', {
        body: { confirm: CONFIRM },
      });
      if (err) throw err;
      await supabase.auth.signOut();
      onDeleted();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not delete the account. Nothing was removed.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-row" style={{ alignItems: 'flex-start' }}>
      <div>
        <div className="settings-row__label">Delete account</div>
        <div className="settings-row__help">
          Permanently removes your account, reading history, saved lessons and reflections from
          Curio&rsquo;s servers.
        </div>
        {open ? (
          <div className="mt-3 max-w-[360px]">
            <label className="c-label" htmlFor="delete-confirm">
              Type {CONFIRM} to confirm
            </label>
            <input
              id="delete-confirm"
              className="c-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
            {error ? (
              <p className="c-error-text mt-2" role="alert">
                {error}
              </p>
            ) : null}
            <div className="flex gap-2 mt-3">
              <button
                className="c-btn c-btn--primary c-btn--small"
                disabled={typed !== CONFIRM || busy}
                onClick={remove}
              >
                {busy ? 'Deleting…' : 'Delete permanently'}
              </button>
              <button
                className="c-btn c-btn--ghost c-btn--small"
                onClick={() => (setOpen(false), setTyped(''))}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {!open ? (
        <button className="c-btn c-btn--ghost c-btn--small" onClick={() => setOpen(true)}>
          Delete account…
        </button>
      ) : null}
    </div>
  );
}
