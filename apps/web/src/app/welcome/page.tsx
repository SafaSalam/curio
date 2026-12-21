'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { deviceTimeZone } from '@curio/scheduling';
import { DEFAULT_EVENING_TIME, DEFAULT_MORNING_TIME } from '@curio/types';
import { LoadingState, ScheduleFields, Switch } from '@curio/ui';
import { useCurio, useStoreState } from '@/lib/curio';

export default function WelcomePage() {
  const { store, syncNow } = useCurio();
  const state = useStoreState(store);
  const router = useRouter();
  const [name, setName] = useState('');
  const [schedule, setSchedule] = useState({
    timezone: deviceTimeZone(),
    morningDeliveryTime: DEFAULT_MORNING_TIME,
    eveningDeliveryTime: DEFAULT_EVENING_TIME,
  });
  const [notify, setNotify] = useState(false);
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
      let desktopNotifications = false;
      if (notify && typeof Notification !== 'undefined')
        desktopNotifications = (await Notification.requestPermission()) === 'granted';
      await store.updatePrefs({
        ...schedule,
        displayName: name.trim() || null,
        desktopNotifications,
        onboarded: true,
      });
      await store.ensureAssignments();
      void syncNow();
      router.push('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    }
  };

  return (
    <div className="page pt-12 max-w-[720px]">
      <p className="c-kicker">Welcome</p>
      <h1 className="page-title mt-2">Two lessons a day. Nothing more.</h1>
      <p className="c-dek mt-4 text-[20px] leading-relaxed">
        Each morning and evening Curio sends one short, carefully sourced reading — history one day,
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
        <div className="flex items-center justify-between gap-6 panel p-4">
          <div>
            <div className="settings-row__label">Notify me in this browser</div>
            <div className="settings-row__help">
              Optional. For dependable delivery, install the desktop or mobile app.
            </div>
          </div>
          <Switch label="Notify me in this browser" checked={notify} onChange={setNotify} />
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
