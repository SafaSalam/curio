import { deviceTimeZone } from '@curio/scheduling';
import { DEFAULT_EVENING_TIME, DEFAULT_MORNING_TIME } from '@curio/types';
import { LoadingState, ScheduleFields, Switch } from '@curio/ui';
import { useEffect, useState } from 'react';
import { useCurio, useStoreState } from '../curio';
import * as native from '../platform';
import { navigate } from '../router';

export function WelcomeView() {
  const { store, syncNow, checkDeliveries } = useCurio();
  const state = useStoreState(store);
  const [name, setName] = useState('');
  const [schedule, setSchedule] = useState({
    timezone: deviceTimeZone(),
    morningDeliveryTime: DEFAULT_MORNING_TIME,
    eveningDeliveryTime: DEFAULT_EVENING_TIME,
  });
  const [popup, setPopup] = useState(true);
  const [notify, setNotify] = useState(true);
  const [atLogin, setAtLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state?.prefs.displayName) setName(state.prefs.displayName);
  }, [state?.prefs.displayName]);

  if (!store || !state)
    return (
      <div className="page">
        <LoadingState />
      </div>
    );

  const finish = async () => {
    setError(null);
    try {
      const desktopNotifications = notify
        ? (await native.requestNotificationPermission()) === 'granted'
        : false;
      // Launch at login only with explicit consent from this screen.
      if (atLogin && native.autostart.supported)
        await native.autostart
          .set(true)
          .catch(() =>
            setError(
              'Curio could not add itself to your login items. You can try again in Settings.',
            ),
          );
      await store.updatePrefs({
        ...schedule,
        displayName: name.trim() || null,
        popupDelivery: popup,
        desktopNotifications,
        onboarded: true,
      });
      await store.ensureAssignments();
      void syncNow();
      void checkDeliveries();
      navigate('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    }
  };

  return (
    <div className="page pt-10 pb-12 max-w-[720px]">
      <p className="c-kicker">Welcome</p>
      <h1 className="page-title mt-2">Two lessons a day. Nothing more.</h1>
      <p className="c-dek mt-4 text-[20px] leading-relaxed">
        Each morning and evening Curio opens one short, carefully sourced reading: history one day,
        linguistics or physics the next. You never pick the topic. That&rsquo;s the point.
      </p>
      <form
        className="mt-10 flex flex-col gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          void finish();
        }}
      >
        <div className="max-w-[420px]">
          <label className="c-label" htmlFor="name">
            What should we call you? (optional)
          </label>
          <input
            id="name"
            className="c-input"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
          />
        </div>
        <fieldset>
          <legend className="c-label">When should your lessons arrive?</legend>
          <ScheduleFields
            value={schedule}
            onChange={(p) => setSchedule({ ...schedule, ...p })}
            idPrefix="welcome"
          />
        </fieldset>
        <div className="panel px-4">
          <div className="settings-row">
            <div>
              <div className="settings-row__label">Open a reading window at delivery time</div>
              <div className="settings-row__help">
                A small window with the lesson, ready when you are.
              </div>
            </div>
            <Switch
              label="Open a reading window at delivery time"
              checked={popup}
              onChange={setPopup}
            />
          </div>
          <div className="settings-row">
            <div>
              <div className="settings-row__label">Allow notifications</div>
              <div className="settings-row__help">
                Your system will ask for permission. Used when the window can&rsquo;t be shown.
              </div>
            </div>
            <Switch label="Allow notifications" checked={notify} onChange={setNotify} />
          </div>
          {native.autostart.supported ? (
            <div className="settings-row">
              <div>
                <div className="settings-row__label">Open Curio when I log in</div>
                <div className="settings-row__help">
                  Recommended, so lessons arrive even if you haven&rsquo;t opened Curio. Off unless
                  you turn it on.
                </div>
              </div>
              <Switch label="Open Curio when I log in" checked={atLogin} onChange={setAtLogin} />
            </div>
          ) : null}
        </div>
        {error ? (
          <p className="c-error-text" role="alert">
            {error}
          </p>
        ) : null}
        <div>
          <button
            type="submit"
            className="c-btn c-btn--primary"
            disabled={schedule.morningDeliveryTime >= schedule.eveningDeliveryTime}
          >
            Start reading
          </button>
        </div>
      </form>
    </div>
  );
}
