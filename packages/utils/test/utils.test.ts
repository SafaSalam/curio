import { describe, expect, it, vi } from 'vitest';
import { backoffMs, createLogger, isEmail, passwordProblem, retry, uuid } from '../src/index';

describe('utils', () => {
  it('makes v4 uuids', () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('retries with backoff then succeeds', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('a'))
      .mockRejectedValueOnce(new Error('b'))
      .mockResolvedValue(7);
    await expect(retry(fn, { wait: async () => {} })).resolves.toBe(7);
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('stops retrying when told to', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('fatal'));
    await expect(retry(fn, { wait: async () => {}, shouldRetry: () => false })).rejects.toThrow(
      'fatal',
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('caps backoff', () => {
    expect(backoffMs(0)).toBe(0);
    expect(backoffMs(1)).toBe(2000);
    expect(backoffMs(30)).toBe(300000);
  });
  it('validates credentials input', () => {
    expect(isEmail('reader@example.org')).toBe(true);
    expect(isEmail('nope@')).toBe(false);
    expect(passwordProblem('short1')).toMatch(/8/);
    expect(passwordProblem('longpassword')).toMatch(/number/);
    expect(passwordProblem('longpassw0rd')).toBeNull();
  });
  it('keeps a bounded log buffer', () => {
    const sink: never[] = [];
    const log = createLogger('t', sink, 3);
    vi.spyOn(console, 'info').mockImplementation(() => {});
    for (let i = 0; i < 5; i++) log.info(`m${i}`);
    expect(log.entries.map((e) => e.message)).toEqual(['m2', 'm3', 'm4']);
  });
});
