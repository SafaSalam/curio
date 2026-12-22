import type { CurioStore } from '@curio/database';

export interface DeliveryChannels {
  openPopup(key: string): Promise<boolean>;
  notify(title: string, body: string): Promise<boolean>;
}

export type DeliveryResult = { key: string; via: 'popup' | 'notification' | 'none' } | null;

/** How long the popup may take to open before we fall back to a notification. */
export const POPUP_TIMEOUT_MS = 8000;

/** Resolves to `false` if `promise` hasn't settled within `ms`. */
function within(promise: Promise<boolean>, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * One scheduler pass for the desktop app. Safe to call as often as we like
 * (launch, every tick, after wake): the store's duplicate guard is persisted
 * *before* anything is shown, so a crash or restart can never present the
 * same lesson twice. Missed slots go to the archive; nothing piles up.
 */
export async function deliverDue(
  store: CurioStore,
  channels: DeliveryChannels,
  now = new Date(),
  popupTimeoutMs = POPUP_TIMEOUT_MS,
): Promise<DeliveryResult> {
  const due = await store.runScheduler(now);
  if (!due) return null;
  const assignment = store.state.assignments[due.key];
  const article = assignment ? store.index.byId.get(assignment.articleId) : undefined;
  if (!article) return null;

  const { popupDelivery, desktopNotifications } = store.state.prefs;
  const title = `Curio · ${due.slot === 'morning' ? 'Morning' : 'Evening'} reading`;
  const body = `${article.title} — ${article.teaser} (${article.estimatedReadMinutes} min)`;

  if (popupDelivery) {
    if (!(await store.markDelivery(due.key, 'popup'))) return null;
    try {
      // A popup that never opens must not swallow the lesson.
      if (await within(channels.openPopup(due.key), popupTimeoutMs))
        return { key: due.key, via: 'popup' };
    } catch {
      /* fall through to a notification */
    }
    await store.markDelivery(due.key, 'failed', 'popup could not be shown');
    const sent = desktopNotifications
      ? await channels.notify(title, body).catch(() => false)
      : false;
    return { key: due.key, via: sent ? 'notification' : 'none' };
  }

  if (desktopNotifications) {
    if (!(await store.markDelivery(due.key, 'notification'))) return null;
    const sent = await channels.notify(title, body).catch(() => false);
    if (!sent) await store.markDelivery(due.key, 'failed', 'notification permission missing');
    return { key: due.key, via: sent ? 'notification' : 'none' };
  }

  // Both channels off: the lesson simply waits on the dashboard.
  await store.markDelivery(due.key, 'failed', 'popup and notifications disabled');
  return { key: due.key, via: 'none' };
}
