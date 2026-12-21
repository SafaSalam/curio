import { describe, expect, it } from 'vitest';
import type { DeliveryPreferences } from '@curio/types';
import {
  catchUp,
  currentDelivery,
  nextDelivery,
  scheduleChanged,
  slotsForDate,
  upcomingDeliveries,
  validatePreferences,
} from '../src/delivery';

const ny: DeliveryPreferences = {
  timezone: 'America/New_York',
  morningDeliveryTime: '09:00',
  eveningDeliveryTime: '19:00',
};

describe('delivery schedule', () => {
  it('produces one morning and one evening slot per day', () => {
    const s = slotsForDate('2026-06-01', ny);
    expect(s.map((x) => x.key)).toEqual(['2026-06-01:morning', '2026-06-01:evening']);
    expect(s[0]!.at.toISOString()).toBe('2026-06-01T13:00:00.000Z');
    expect(s[1]!.at.toISOString()).toBe('2026-06-01T23:00:00.000Z');
  });

  it('finds the next delivery from any moment', () => {
    expect(nextDelivery(new Date('2026-06-01T12:00:00Z'), ny).key).toBe('2026-06-01:morning');
    expect(nextDelivery(new Date('2026-06-01T15:00:00Z'), ny).key).toBe('2026-06-01:evening');
    expect(nextDelivery(new Date('2026-06-02T01:00:00Z'), ny).key).toBe('2026-06-02:morning');
  });

  it('returns the current (latest passed) delivery', () => {
    expect(currentDelivery(new Date('2026-06-01T12:00:00Z'), ny).key).toBe('2026-05-31:evening');
    expect(currentDelivery(new Date('2026-06-01T13:00:00Z'), ny).key).toBe('2026-06-01:morning');
  });

  it('keeps 09:00 local across a DST change (no drift)', () => {
    const up = upcomingDeliveries(new Date('2026-03-06T12:00:00Z'), ny, 4).filter(
      (s) => s.slot === 'morning',
    );
    expect(up.map((s) => s.at.toISOString())).toEqual([
      '2026-03-06T14:00:00.000Z',
      '2026-03-07T14:00:00.000Z',
      '2026-03-08T13:00:00.000Z',
      '2026-03-09T13:00:00.000Z',
    ]);
  });

  it('recalculates when the user changes timezone', () => {
    const now = new Date('2026-06-01T10:00:00Z');
    const karachi = { ...ny, timezone: 'Asia/Karachi' };
    expect(scheduleChanged(ny, karachi)).toBe(true);
    expect(nextDelivery(now, karachi).key).toBe('2026-06-01:evening'); // 14:00Z
    expect(nextDelivery(now, karachi).at.toISOString()).toBe('2026-06-01T14:00:00.000Z');
  });

  it('recalculates when the user changes delivery time', () => {
    const now = new Date('2026-06-01T12:30:00Z'); // 08:30 NY
    expect(nextDelivery(now, ny).at.toISOString()).toBe('2026-06-01T13:00:00.000Z');
    const early = { ...ny, morningDeliveryTime: '08:00' };
    expect(nextDelivery(now, early).slot).toBe('evening');
  });

  it('validates preferences', () => {
    expect(() => validatePreferences({ ...ny, timezone: 'Nope/Nowhere' })).toThrow(/timezone/);
    expect(() => validatePreferences({ ...ny, morningDeliveryTime: '20:00' })).toThrow(/earlier/);
    expect(() => validatePreferences({ ...ny, eveningDeliveryTime: '7pm' })).toThrow(/evening/);
    expect(() => validatePreferences(ny)).not.toThrow();
  });
});

describe('catchUp (sleep / restart recovery)', () => {
  it('delivers a lesson that came due during a short sleep', () => {
    const r = catchUp(
      new Date('2026-06-01T13:20:00Z'),
      new Date('2026-06-01T12:50:00Z'),
      ny,
      new Set(),
    );
    expect(r.deliverNow?.key).toBe('2026-06-01:morning');
    expect(r.missed).toEqual([]);
  });

  it('after several missed days presents only the latest and archives the rest (no backlog)', () => {
    const r = catchUp(
      new Date('2026-06-04T13:30:00Z'),
      new Date('2026-06-01T12:00:00Z'),
      ny,
      new Set(),
    );
    expect(r.deliverNow?.key).toBe('2026-06-04:morning');
    expect(r.missed.map((m) => m.key)).toEqual([
      '2026-06-01:morning',
      '2026-06-01:evening',
      '2026-06-02:morning',
      '2026-06-02:evening',
      '2026-06-03:morning',
      '2026-06-03:evening',
    ]);
  });

  it('does not pop up a stale lesson outside the grace window', () => {
    const r = catchUp(
      new Date('2026-06-01T22:00:00Z'),
      new Date('2026-06-01T12:00:00Z'),
      ny,
      new Set(),
    );
    expect(r.deliverNow).toBeNull();
    expect(r.missed.map((m) => m.key)).toEqual(['2026-06-01:morning']);
  });

  it('is idempotent: already-handled deliveries are never re-delivered', () => {
    const handled = new Set(['2026-06-01:morning']);
    const r = catchUp(
      new Date('2026-06-01T13:20:00Z'),
      new Date('2026-06-01T12:50:00Z'),
      ny,
      handled,
    );
    expect(r.deliverNow).toBeNull();
    expect(r.missed).toEqual([]);
  });

  it('does nothing when the clock has not advanced', () => {
    const t = new Date('2026-06-01T13:20:00Z');
    expect(catchUp(t, t, ny, new Set())).toEqual({ deliverNow: null, missed: [] });
  });
});
