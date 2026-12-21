'use client';

import { useMemo } from 'react';
import { deviceTimeZone } from '@curio/scheduling';

export function timeZones(): string[] {
  try {
    const list = (
      Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
    ).supportedValuesOf?.('timeZone');
    if (list?.length) return list.includes('UTC') ? list : ['UTC', ...list];
  } catch {
    /* ignore */
  }
  return ['UTC', deviceTimeZone()];
}

export function ScheduleFields({
  value,
  onChange,
  idPrefix = 'sched',
}: {
  value: { timezone: string; morningDeliveryTime: string; eveningDeliveryTime: string };
  onChange: (
    v: Partial<{ timezone: string; morningDeliveryTime: string; eveningDeliveryTime: string }>,
  ) => void;
  idPrefix?: string;
}) {
  const zones = useMemo(timeZones, []);
  const invalid = value.morningDeliveryTime >= value.eveningDeliveryTime;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div>
        <label className="c-label" htmlFor={`${idPrefix}-morning`}>
          Morning lesson
        </label>
        <input
          id={`${idPrefix}-morning`}
          className="c-input"
          type="time"
          value={value.morningDeliveryTime}
          onChange={(e) => onChange({ morningDeliveryTime: e.target.value })}
          required
        />
      </div>
      <div>
        <label className="c-label" htmlFor={`${idPrefix}-evening`}>
          Evening lesson
        </label>
        <input
          id={`${idPrefix}-evening`}
          className="c-input"
          type="time"
          value={value.eveningDeliveryTime}
          onChange={(e) => onChange({ eveningDeliveryTime: e.target.value })}
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? `${idPrefix}-err` : undefined}
        />
      </div>
      <div>
        <label className="c-label" htmlFor={`${idPrefix}-tz`}>
          Timezone
        </label>
        <select
          id={`${idPrefix}-tz`}
          className="c-select"
          value={value.timezone}
          onChange={(e) => onChange({ timezone: e.target.value })}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>
      {invalid ? (
        <p id={`${idPrefix}-err`} className="c-error-text sm:col-span-3">
          The morning lesson must come before the evening lesson.
        </p>
      ) : null}
    </div>
  );
}
