/** Small, dependency-free helpers shared by every platform. */

export function uuid(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface RetryOptions {
  retries?: number;
  baseMs?: number;
  maxMs?: number;
  /** Return false to stop retrying (e.g. for 4xx errors). */
  shouldRetry?: (err: unknown, attempt: number) => boolean;
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
  wait?: (ms: number) => Promise<void>;
}

/** Retry with exponential backoff and full jitter. */
export async function retry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const {
    retries = 4,
    baseMs = 400,
    maxMs = 15_000,
    shouldRetry = () => true,
    onRetry,
    wait = sleep,
  } = opts;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !shouldRetry(err, attempt)) throw err;
      const delay = Math.random() * Math.min(maxMs, baseMs * 2 ** attempt);
      onRetry?.(err, attempt + 1, delay);
      await wait(delay);
    }
  }
}

/** Backoff delay for the n-th consecutive failure (used by background sync). */
export function backoffMs(failures: number, baseMs = 2_000, maxMs = 5 * 60_000): number {
  return failures <= 0 ? 0 : Math.min(maxMs, baseMs * 2 ** (failures - 1));
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export interface LogEntry {
  level: LogLevel;
  scope: string;
  message: string;
  data?: unknown;
  at: string;
}

/** Tiny structured logger with an in-memory ring buffer (surfaced in Settings → Diagnostics). */
export function createLogger(scope: string, sink: LogEntry[] = [], max = 200) {
  const log = (level: LogLevel, message: string, data?: unknown) => {
    const entry: LogEntry = { level, scope, message, data, at: new Date().toISOString() };
    sink.push(entry);
    if (sink.length > max) sink.splice(0, sink.length - max);
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info;
    if (level !== 'debug') fn(`[curio:${scope}] ${message}`, data ?? '');
  };
  return {
    entries: sink,
    debug: (m: string, d?: unknown) => log('debug', m, d),
    info: (m: string, d?: unknown) => log('info', m, d),
    warn: (m: string, d?: unknown) => log('warn', m, d),
    error: (m: string, d?: unknown) => log('error', m, d),
  };
}
export type Logger = ReturnType<typeof createLogger>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function isEmail(s: string): boolean {
  return EMAIL_RE.test(s.trim()) && s.length <= 254;
}

/** Validate a password for sign-up; returns an error message or null. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (pw.length > 128) return 'Use at most 128 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw))
    return 'Include at least one letter and one number.';
  return null;
}

export function formatClock(time: string, locale?: string): string {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(Date.UTC(2000, 0, 1, h, m));
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(d);
}
