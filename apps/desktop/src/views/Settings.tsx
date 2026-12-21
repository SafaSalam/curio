import { isEmail, passwordProblem } from '@curio/utils';
import { LoadingState, ScheduleFields, Switch } from '@curio/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { useCurio, useStoreState } from '../curio';
import * as native from '../platform';

type Status = { kind: 'ok' | 'error'; text: string } | null;

export function SettingsView() {
  const { store, supabase, user, syncNow, online, checkDeliveries } = useCurio();
  const state = useStoreState(store);
  const [draft, setDraft] = useState<{
    timezone: string;
    morningDeliveryTime: string;
    eveningDeliveryTime: string;
  } | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [permission, setPermission] = useState<native.NotificationPermission>('default');
  const [launchAtLogin, setLaunchAtLogin] = useState<boolean | null>(null);

  useEffect(() => {
    if (state && !draft)
      setDraft({
        timezone: state.prefs.timezone,
        morningDeliveryTime: state.prefs.morningDeliveryTime,
        eveningDeliveryTime: state.prefs.eveningDeliveryTime,
      });
  }, [state, draft]);
  useEffect(() => {
    void native.notificationPermission().then(setPermission);
    void native.autostart
      .isEnabled()
      .then(setLaunchAtLogin)
      .catch(() => setLaunchAtLogin(false));
  }, []);

  if (!store || !state || !draft)
    return (
      <div className="page">
        <LoadingState />
      </div>
    );
  const prefs = state.prefs;
  const dirty =
    draft.timezone !== prefs.timezone ||
    draft.morningDeliveryTime !== prefs.morningDeliveryTime ||
    draft.eveningDeliveryTime !== prefs.eveningDeliveryTime;

  const saveSchedule = async () => {
    try {
      await store.updatePrefs(draft);
      await store.ensureAssignments();
      setStatus({
        kind: 'ok',
        text: 'Delivery schedule updated. Upcoming lessons were rescheduled.',
      });
      void syncNow();
      void checkDeliveries();
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : 'Could not save' });
    }
  };

  const toggleNotifications = async (on: boolean) => {
    if (on) {
      const p = await native.requestNotificationPermission();
      setPermission(p);
      if (p !== 'granted') {
        setStatus({
          kind: 'error',
          text: 'Notifications are turned off for Curio in your system settings. Lessons still open in the reading window.',
        });
        return store.updatePrefs({ desktopNotifications: false });
      }
    }
    await store.updatePrefs({ desktopNotifications: on });
  };

  const toggleLaunchAtLogin = async (on: boolean) => {
    try {
      await native.autostart.set(on);
      setLaunchAtLogin(await native.autostart.isEnabled());
    } catch (e) {
      setStatus({
        kind: 'error',
        text: `Could not change the login item: ${e instanceof Error ? e.message : String(e)}`,
      });
    }
  };

  return (
    <div className="page pt-8 pb-12 max-w-[820px]">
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
              Paper by day, ink by night, or follow your system.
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
            <div className="settings-row__label">Reduce motion</div>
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
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Lesson window</div>
            <div className="settings-row__help">
              Opens a small reading window when a lesson arrives.
            </div>
          </div>
          <Switch
            label="Lesson window"
            checked={prefs.popupDelivery}
            onChange={(v) => store.updatePrefs({ popupDelivery: v })}
          />
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Notifications</div>
            <div className="settings-row__help">
              {permission === 'denied' || permission === 'unsupported'
                ? 'Turned off in your system settings.'
                : prefs.popupDelivery
                  ? 'Used if the lesson window can’t be shown.'
                  : 'A system notification announces each lesson.'}
            </div>
          </div>
          <Switch
            label="Notifications"
            checked={prefs.desktopNotifications && permission === 'granted'}
            disabled={permission === 'unsupported'}
            onChange={toggleNotifications}
          />
        </div>
      </section>

      <section className="mt-10" aria-labelledby="startup">
        <h2 id="startup" className="section-title border-b border-rule pb-3">
          Running in the background
        </h2>
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Open Curio when you log in</div>
            <div className="settings-row__help">
              {native.autostart.supported
                ? 'Curio starts quietly in the menu bar or system tray so lessons arrive on time.'
                : 'Available in the desktop app.'}
            </div>
          </div>
          <Switch
            label="Open Curio when you log in"
            checked={Boolean(launchAtLogin)}
            disabled={!native.autostart.supported || launchAtLogin === null}
            onChange={toggleLaunchAtLogin}
          />
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row__label">Closing the window keeps Curio running</div>
            <div className="settings-row__help">
              Lessons still arrive while the window is closed. To stop Curio completely, quit it
              here or from the tray icon.
            </div>
          </div>
          <button
            className="c-btn c-btn--secondary c-btn--small whitespace-nowrap"
            disabled={!native.isTauri}
            onClick={() => void native.quitApp()}
          >
            Quit Curio
          </button>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="account">
        <h2 id="account" className="section-title border-b border-rule pb-3">
          Account
        </h2>
        {!supabase ? (
          <p className="font-sans text-[15px] text-muted py-5">
            This build runs in guest mode, and your reading lives on this computer. To enable
            accounts and sync, add the Supabase settings described in the README.
          </p>
        ) : !user ? (
          <SignInForm onDone={(text) => setStatus({ kind: 'ok', text })} />
        ) : (
          <div className="settings-row">
            <div>
              <div className="settings-row__label">{user.email}</div>
              <div className="settings-row__help">
                {online
                  ? state.outbox.length
                    ? `${state.outbox.length} change(s) waiting to sync`
                    : `Synced${state.sync.lastPulledAt ? ` ${new Date(state.sync.lastPulledAt).toLocaleTimeString()}` : ''}`
                  : 'Offline. Changes sync when you reconnect.'}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="c-btn c-btn--secondary c-btn--small" onClick={() => syncNow()}>
                Sync now
              </button>
              <button
                className="c-btn c-btn--ghost c-btn--small"
                onClick={() => supabase.auth.signOut()}
              >
                Sign out
              </button>
            </div>
          </div>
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

const siteUrl = (import.meta.env.VITE_SITE_URL ?? '').replace(/\/$/, '');

function SignInForm({ onDone }: { onDone: (message: string) => void }) {
  const { supabase } = useCurio();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!supabase) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEmail(email)) return setError('Enter a valid email address.');
    if (mode === 'signup') {
      const problem = passwordProblem(password);
      if (problem) return setError(problem);
    }
    setBusy(true);
    try {
      const { error: err } =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({
              email,
              password,
              options: siteUrl ? { emailRedirectTo: `${siteUrl}/auth/callback` } : undefined,
            });
      if (err) throw err;
      onDone(
        mode === 'signin'
          ? 'Signed in. Your guest reading has moved to your account.'
          : 'Check your inbox to confirm your email, then sign in here.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setError(null);
    if (!isEmail(email)) return setError('Enter your email address first.');
    const { error: err } = await supabase.auth.resetPasswordForEmail(
      email,
      siteUrl ? { redirectTo: `${siteUrl}/auth/update-password` } : undefined,
    );
    if (err) setError(err.message);
    else onDone('If that address has an account, a reset link is on its way.');
  };

  return (
    <form className="py-5 grid gap-4 max-w-[420px]" onSubmit={submit} noValidate>
      <p className="settings-row__help">
        Sign in to sync lessons, progress and your library across devices. Your guest history comes
        with you.
      </p>
      <div>
        <label className="c-label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          className="c-input"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div>
        <label className="c-label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          className="c-input"
          type="password"
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      {error ? (
        <p className="c-error-text" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 items-center">
        <button className="c-btn c-btn--primary" type="submit" disabled={busy}>
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
        <button
          className="c-btn c-btn--ghost"
          type="button"
          onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
        >
          {mode === 'signin' ? 'Create an account instead' : 'I already have an account'}
        </button>
        {mode === 'signin' ? (
          <button className="c-btn c-btn--ghost c-btn--small" type="button" onClick={reset}>
            Forgot password?
          </button>
        ) : null}
      </div>
    </form>
  );
}
