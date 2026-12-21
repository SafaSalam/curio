import { describe, expect, it } from 'vitest';
import {
  addDays,
  isValidLocalDate,
  isValidTimeZone,
  localDateOf,
  localTimeOf,
  zonedTimeToUtc,
} from '../src/timezone';

describe('zonedTimeToUtc', () => {
  it('converts a normal wall time', () => {
    expect(zonedTimeToUtc('2026-06-15', '09:00', 'Asia/Karachi').toISOString()).toBe(
      '2026-06-15T04:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-01-15', '19:00', 'America/New_York').toISOString()).toBe(
      '2026-01-16T00:00:00.000Z',
    );
  });

  it('handles half-hour and 45-minute offsets', () => {
    expect(zonedTimeToUtc('2026-05-01', '09:00', 'Asia/Kolkata').toISOString()).toBe(
      '2026-05-01T03:30:00.000Z',
    );
    expect(zonedTimeToUtc('2026-05-01', '09:00', 'Asia/Kathmandu').toISOString()).toBe(
      '2026-05-01T03:15:00.000Z',
    );
  });

  it('respects daylight saving on either side of a transition', () => {
    // New York: EST (-5) before 2026-03-08, EDT (-4) after.
    expect(zonedTimeToUtc('2026-03-07', '09:00', 'America/New_York').toISOString()).toBe(
      '2026-03-07T14:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-03-08', '09:00', 'America/New_York').toISOString()).toBe(
      '2026-03-08T13:00:00.000Z',
    );
  });

  it('moves a nonexistent (spring-forward) time forward by the gap', () => {
    const d = zonedTimeToUtc('2026-03-08', '02:30', 'America/New_York');
    expect(localTimeOf(d, 'America/New_York')).toBe('03:30');
    expect(d.toISOString()).toBe('2026-03-08T07:30:00.000Z');
  });

  it('uses the earlier instant for an ambiguous (fall-back) time', () => {
    // 01:30 happens twice on 2026-11-01 in New York; first is EDT (-4).
    expect(zonedTimeToUtc('2026-11-01', '01:30', 'America/New_York').toISOString()).toBe(
      '2026-11-01T05:30:00.000Z',
    );
  });

  it('handles southern-hemisphere DST (Sydney)', () => {
    expect(zonedTimeToUtc('2026-01-10', '09:00', 'Australia/Sydney').toISOString()).toBe(
      '2026-01-09T22:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-07-10', '09:00', 'Australia/Sydney').toISOString()).toBe(
      '2026-07-09T23:00:00.000Z',
    );
  });

  it('rejects invalid input', () => {
    expect(() => zonedTimeToUtc('2026-02-30', '09:00', 'UTC')).toThrow();
    expect(() => zonedTimeToUtc('2026-02-01', '25:00', 'UTC')).toThrow();
  });
});

describe('helpers', () => {
  it('derives the local date across the date line', () => {
    const instant = new Date('2026-06-15T22:30:00Z');
    expect(localDateOf(instant, 'UTC')).toBe('2026-06-15');
    expect(localDateOf(instant, 'Pacific/Auckland')).toBe('2026-06-16');
    expect(localDateOf(instant, 'America/Los_Angeles')).toBe('2026-06-15');
  });
  it('adds days across months and leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('validates timezones and dates', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidLocalDate('2026-13-01')).toBe(false);
  });
});
