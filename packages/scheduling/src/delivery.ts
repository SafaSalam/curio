import type { DeliveryPreferences, IsoTimestamp, LocalDate, Slot } from '@curio/types';
import { SLOTS } from '@curio/types';
import {
  addDays,
  isValidLocalTime,
  isValidTimeZone,
  localDateOf,
  zonedTimeToUtc,
} from './timezone';

export interface DeliverySlot {
  /** Stable identity of a delivery: `YYYY-MM-DD:morning`. */
  key: string;
  localDate: LocalDate;
  slot: Slot;
  /** Canonical UTC instant. */
  at: Date;
}

export function deliveryKey(localDate: LocalDate, slot: Slot): string {
  return `${localDate}:${slot}`;
}

export function parseDeliveryKey(key: string): { localDate: LocalDate; slot: Slot } | null {
  const m = /^(\d{4}-\d{2}-\d{2}):(morning|evening)$/.exec(key);
  return m ? { localDate: m[1]!, slot: m[2] as Slot } : null;
}

export class InvalidPreferencesError extends Error {}

/** Validate delivery preferences; morning must come before evening on the same day. */
export function validatePreferences(p: DeliveryPreferences): void {
  if (!isValidTimeZone(p.timezone))
    throw new InvalidPreferencesError(`Unknown timezone "${p.timezone}"`);
  if (!isValidLocalTime(p.morningDeliveryTime))
    throw new InvalidPreferencesError(`Invalid morning time "${p.morningDeliveryTime}"`);
  if (!isValidLocalTime(p.eveningDeliveryTime))
    throw new InvalidPreferencesError(`Invalid evening time "${p.eveningDeliveryTime}"`);
  if (p.morningDeliveryTime >= p.eveningDeliveryTime)
    throw new InvalidPreferencesError('Morning delivery must be earlier than evening delivery');
}

/** The two delivery instants for a local date. */
export function slotsForDate(localDate: LocalDate, prefs: DeliveryPreferences): DeliverySlot[] {
  return SLOTS.map((slot) => {
    const time = slot === 'morning' ? prefs.morningDeliveryTime : prefs.eveningDeliveryTime;
    return {
      key: deliveryKey(localDate, slot),
      localDate,
      slot,
      at: zonedTimeToUtc(localDate, time, prefs.timezone),
    };
  });
}

/** Upcoming deliveries strictly after `now`, for `days` local days starting today. */
export function upcomingDeliveries(
  now: Date,
  prefs: DeliveryPreferences,
  days = 7,
): DeliverySlot[] {
  const today = localDateOf(now, prefs.timezone);
  const out: DeliverySlot[] = [];
  for (let i = 0; i <= days; i++) {
    for (const s of slotsForDate(addDays(today, i), prefs)) {
      if (s.at.getTime() > now.getTime()) out.push(s);
    }
  }
  return out.slice(0, days * 2);
}

export function nextDelivery(now: Date, prefs: DeliveryPreferences): DeliverySlot {
  return upcomingDeliveries(now, prefs, 2)[0]!;
}

/** The most recent delivery at or before `now`. */
export function currentDelivery(now: Date, prefs: DeliveryPreferences): DeliverySlot {
  const today = localDateOf(now, prefs.timezone);
  const candidates = [...slotsForDate(addDays(today, -1), prefs), ...slotsForDate(today, prefs)];
  const past = candidates.filter((s) => s.at.getTime() <= now.getTime());
  return past[past.length - 1]!;
}

export interface CatchUpResult {
  /** The single delivery to present now (if any). */
  deliverNow: DeliverySlot | null;
  /** Deliveries that passed while the device was asleep/offline; archive them as missed. */
  missed: DeliverySlot[];
}

/**
 * Work out what to do after a gap in which the scheduler could not run —
 * app restart, computer sleep, or a long time offline.
 *
 * Rules (no accumulating backlog):
 *  - Only the latest passed delivery is presented, and only if it happened
 *    within `graceMs` (default 6h) — otherwise it is simply archived.
 *  - Every other passed delivery since `lastRunAt` is reported as missed.
 *  - Anything already in `handled` (delivered / completed / dismissed) is skipped,
 *    which makes repeated calls idempotent.
 */
export function catchUp(
  now: Date,
  lastRunAt: Date,
  prefs: DeliveryPreferences,
  handled: ReadonlySet<string>,
  graceMs = 6 * 60 * 60 * 1000,
): CatchUpResult {
  if (lastRunAt.getTime() >= now.getTime()) return { deliverNow: null, missed: [] };
  // Never look back further than 14 days — older gaps are just history.
  const floor = Math.max(lastRunAt.getTime(), now.getTime() - 14 * 86_400_000);
  const startDate = addDays(localDateOf(new Date(floor), prefs.timezone), -1);
  const endDate = localDateOf(now, prefs.timezone);

  const passed: DeliverySlot[] = [];
  for (let d = startDate; d <= endDate; d = addDays(d, 1)) {
    for (const s of slotsForDate(d, prefs)) {
      const t = s.at.getTime();
      if (t > floor && t <= now.getTime() && !handled.has(s.key)) passed.push(s);
    }
  }
  passed.sort((a, b) => a.at.getTime() - b.at.getTime());
  const latest = passed[passed.length - 1];
  if (latest && now.getTime() - latest.at.getTime() <= graceMs) {
    return { deliverNow: latest, missed: passed.slice(0, -1) };
  }
  return { deliverNow: null, missed: passed };
}

/** Milliseconds until the next delivery, capped so timers re-check periodically (sleep drift). */
export function msUntil(target: Date, now: Date, cap = 60_000): number {
  return Math.max(0, Math.min(cap, target.getTime() - now.getTime()));
}

/** True if two preference sets produce a different schedule (so reschedule is needed). */
export function scheduleChanged(a: DeliveryPreferences, b: DeliveryPreferences): boolean {
  return (
    a.timezone !== b.timezone ||
    a.morningDeliveryTime !== b.morningDeliveryTime ||
    a.eveningDeliveryTime !== b.eveningDeliveryTime
  );
}

export function isoAt(s: DeliverySlot): IsoTimestamp {
  return s.at.toISOString();
}
