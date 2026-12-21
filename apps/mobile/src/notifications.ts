import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { PlannedNotification } from './notify-plan';

export const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const CHANNEL = 'lessons';

export type Permission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

if (supported) {
  // Show a lesson that arrives while Curio is open as a banner too.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function prepareChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Daily lessons',
    description: 'Your morning and evening Curio readings',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#6B2226',
  });
}

export async function permission(): Promise<Permission> {
  if (!supported) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL)
    return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Asks the OS once. After a refusal the only way back is the system settings. */
export async function requestPermission(): Promise<Permission> {
  if (!supported) return 'unsupported';
  await prepareChannel();
  const current = await permission();
  if (current === 'granted' || current === 'denied') return current;
  const p = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

export function openSystemSettings(): Promise<void> {
  return Linking.openSettings();
}

/**
 * Makes the OS schedule match the plan: keeps notifications that are still
 * right, cancels stale ones (rescheduled, completed, signed out) and adds
 * new ones. Identifiers are delivery keys, so this is idempotent.
 */
export async function applyPlan(
  plan: PlannedNotification[],
): Promise<{ scheduled: number; cancelled: number }> {
  if (!supported) return { scheduled: 0, cancelled: 0 };
  const wanted = new Map(plan.map((p) => [p.key, p]));
  let cancelled = 0;
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
    const p = wanted.get(n.identifier);
    const data = n.content.data as { at?: string; url?: string } | undefined;
    if (p && data?.at === p.at.toISOString() && data?.url === p.url && n.content.body === p.body) {
      wanted.delete(n.identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
      cancelled++;
    }
  }
  for (const p of wanted.values()) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.key,
      content: {
        title: p.title,
        subtitle: p.subtitle,
        body: p.body,
        data: { url: p.url, key: p.key, at: p.at.toISOString() },
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: p.at,
        channelId: CHANNEL,
      },
    });
  }
  return { scheduled: wanted.size, cancelled };
}

export async function cancelAll(): Promise<void> {
  if (supported) await Notifications.cancelAllScheduledNotificationsAsync();
}
