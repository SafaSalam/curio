import type { CatalogIndex } from '@curio/content';
import type { LocalState } from '@curio/database';

export interface PlannedNotification {
  /** Delivery key, also used as the OS notification identifier. */
  key: string;
  at: Date;
  title: string;
  subtitle: string;
  body: string;
  /** Deep link opened when the notification is tapped. */
  url: string;
}

/**
 * Which local notifications should exist right now: one per upcoming,
 * unhandled lesson. Pure, so it can be tested and re-run after every change
 * (new assignments, schedule or timezone change, sign-in, completion).
 */
export function planNotifications(
  state: LocalState,
  index: CatalogIndex,
  now: Date,
): PlannedNotification[] {
  const plan: PlannedNotification[] = [];
  for (const [key, a] of Object.entries(state.assignments)) {
    const at = new Date(a.scheduledFor);
    if (at <= now || a.status !== 'scheduled' || state.deliveries[key]) continue;
    const article = index.byId.get(a.articleId);
    if (!article) continue;
    plan.push({
      key,
      at,
      title: `Curio · ${a.slot === 'morning' ? 'Morning' : 'Evening'} reading`,
      subtitle: `${article.estimatedReadMinutes} min read · ${index.domainName(article.domain)}`,
      body: `${article.title}. ${article.teaser}`,
      url: `curio://read/${article.slug}`,
    });
  }
  return plan.sort((x, y) => x.at.getTime() - y.at.getTime());
}

/** Only deep links to lessons are honoured. */
export function slugFromUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const m = /^curio:\/\/read\/([a-z0-9-]{1,120})$/.exec(url);
  return m ? m[1]! : null;
}
