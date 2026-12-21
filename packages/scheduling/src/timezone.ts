import type { IanaTimeZone, IsoTimestamp, LocalDate, LocalTime } from '@curio/types';

/**
 * Dependency-free timezone helpers built on `Intl.DateTimeFormat`.
 * All canonical instants are UTC; local dates/times are wall-clock values
 * in an IANA timezone.
 */

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidLocalTime(t: string): t is LocalTime {
  return TIME_RE.test(t);
}

export function isValidLocalDate(d: string): d is LocalDate {
  const m = DATE_RE.exec(d);
  if (!m) return false;
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, da));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === da;
}

export function parseLocalTime(t: LocalTime): { hour: number; minute: number } {
  const m = TIME_RE.exec(t);
  if (!m) throw new RangeError(`Invalid local time "${t}" (expected HH:MM)`);
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Wall-clock components of an instant in a timezone. */
export function wallClock(instant: Date, timeZone: IanaTimeZone): WallClock {
  const parts = formatter(timeZone).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

/** Offset (ms) of `timeZone` from UTC at `instant`. Positive east of Greenwich. */
export function offsetMs(instant: Date, timeZone: IanaTimeZone): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return asUtc - truncated;
}

/** Local calendar date (YYYY-MM-DD) of an instant in a timezone. */
export function localDateOf(instant: Date, timeZone: IanaTimeZone): LocalDate {
  const w = wallClock(instant, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** Local wall time (HH:MM) of an instant in a timezone. */
export function localTimeOf(instant: Date, timeZone: IanaTimeZone): LocalTime {
  const w = wallClock(instant, timeZone);
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

/**
 * Convert a local date + wall time in `timeZone` to a UTC instant.
 *
 * DST handling:
 *  - **Gap** (spring forward, the wall time does not exist): the instant is
 *    moved forward by the size of the gap, e.g. 02:30 → 03:30. This matches
 *    what people expect from an alarm clock.
 *  - **Overlap** (fall back, the wall time happens twice): the *earlier*
 *    occurrence is used so a delivery is never late.
 */
export function zonedTimeToUtc(date: LocalDate, time: LocalTime, timeZone: IanaTimeZone): Date {
  if (!isValidLocalDate(date)) throw new RangeError(`Invalid local date "${date}"`);
  const { hour, minute } = parseLocalTime(time);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const naive = Date.UTC(y, m - 1, d, hour, minute);

  // Two candidate offsets: those in force ~a day either side cover every real transition.
  const before = offsetMs(new Date(naive - 86_400_000), timeZone);
  const after = offsetMs(new Date(naive + 86_400_000), timeZone);
  const candidates = [...new Set([before, after])]
    .map((off) => naive - off)
    .filter((ts) => {
      const w = wallClock(new Date(ts), timeZone);
      return w.hour === hour && w.minute === minute && w.day === d;
    })
    .sort((a, b) => a - b);

  if (candidates.length > 0) return new Date(candidates[0]!);

  // Nonexistent wall time (spring-forward gap). Interpreting it with the
  // pre-transition offset lands exactly "gap" later on the wall clock.
  return new Date(naive - before);
}

/** Add whole calendar days to a local date. */
export function addDays(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function toIso(d: Date): IsoTimestamp {
  return d.toISOString();
}

/** Guess the device timezone, falling back to UTC. */
export function deviceTimeZone(): IanaTimeZone {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && isValidTimeZone(tz) ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
