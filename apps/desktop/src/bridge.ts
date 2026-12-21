import type { CurioStore, LocalState } from '@curio/database';
import { emitTo, on } from './platform';

/**
 * The main window owns the one CurioStore (and its SQLite file). The popup is
 * a thin view: it receives state snapshots and sends actions back, so two
 * webviews never write the database concurrently.
 */
export type PopupAction =
  | { type: 'opened'; key: string }
  | { type: 'progress'; articleId: string; percent: number; seconds: number }
  | { type: 'complete'; articleId: string }
  | { type: 'save'; articleId: string; saved: boolean }
  | { type: 'reflect'; articleId: string; text: string }
  | { type: 'open-in-main'; slug: string };

export const EVENTS = {
  state: 'curio://state',
  requestState: 'curio://request-state',
  action: 'curio://popup-action',
  popupShow: 'popup-show',
  navigate: 'navigate',
  tick: 'scheduler-tick',
} as const;

export function isPopupAction(v: unknown): v is PopupAction {
  if (!v || typeof v !== 'object') return false;
  const a = v as Record<string, unknown>;
  const str = (k: string) =>
    typeof a[k] === 'string' && (a[k] as string).length > 0 && (a[k] as string).length < 4000;
  switch (a.type) {
    case 'opened':
      return str('key');
    case 'progress':
      return str('articleId') && typeof a.percent === 'number' && typeof a.seconds === 'number';
    case 'complete':
      return str('articleId');
    case 'save':
      return str('articleId') && typeof a.saved === 'boolean';
    case 'reflect':
      return str('articleId') && str('text');
    case 'open-in-main':
      return str('slug');
    default:
      return false;
  }
}

/** Applies a popup action to the store. Unknown articles are ignored. */
export async function applyPopupAction(
  store: CurioStore,
  action: PopupAction,
  showMain: (route: string) => Promise<void>,
): Promise<void> {
  const known = (id: string) => store.index.byId.has(id);
  switch (action.type) {
    case 'opened':
      if (store.state.assignments[action.key]) await store.setReadingStatus(action.key, 'opened');
      return;
    case 'progress':
      if (known(action.articleId))
        await store.recordProgress(action.articleId, action.percent, action.seconds);
      return;
    case 'complete':
      if (known(action.articleId)) await store.complete(action.articleId);
      return;
    case 'save':
      if (known(action.articleId)) await store.setSaved(action.articleId, action.saved);
      return;
    case 'reflect':
      if (known(action.articleId)) await store.addReflection(action.articleId, action.text);
      return;
    case 'open-in-main':
      if (store.index.bySlug.has(action.slug)) await showMain(`#/read/${action.slug}`);
      return;
  }
}

/** Main window side: serve state to the popup and execute its actions. */
export async function servePopup(
  store: CurioStore,
  showMain: (route: string) => Promise<void>,
): Promise<() => void> {
  const push = (s: LocalState) => void emitTo('popup', EVENTS.state, s).catch(() => {});
  const unsubscribe = store.subscribe(push);
  const offRequest = await on(EVENTS.requestState, () => push(store.state));
  const offAction = await on<unknown>(EVENTS.action, (payload) => {
    if (isPopupAction(payload))
      void applyPopupAction(store, payload, showMain).catch((e) =>
        console.error('popup action failed', e),
      );
  });
  return () => {
    unsubscribe();
    offRequest();
    offAction();
  };
}
