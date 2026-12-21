import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import {
  ScheduleEditor,
  scheduleProblem,
  type Schedule,
} from '../../src/components/ScheduleEditor';
import {
  Button,
  Chip,
  Loading,
  Sans,
  Screen,
  Section,
  SwitchRow,
  Title,
  useAppTheme,
} from '../../src/components/ui';
import { supabaseConfig, useCurio, useStoreState } from '../../src/curio';
import { openSystemSettings } from '../../src/notifications';
import { fonts } from '../../src/theme';

export default function SettingsScreen() {
  const { store, user, supabase, notificationsOn, permission, setNotificationsOn, refresh } =
    useCurio();
  const state = useStoreState(store);
  const t = useAppTheme();
  const [draft, setDraft] = useState<Schedule | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    if (state && !draft)
      setDraft({
        morningDeliveryTime: state.prefs.morningDeliveryTime,
        eveningDeliveryTime: state.prefs.eveningDeliveryTime,
        timezone: state.prefs.timezone,
      });
  }, [state, draft]);

  if (!store || !state || !draft) return <Loading />;
  const prefs = state.prefs;
  const problem = scheduleProblem(draft);
  const dirty =
    draft.morningDeliveryTime !== prefs.morningDeliveryTime ||
    draft.eveningDeliveryTime !== prefs.eveningDeliveryTime ||
    draft.timezone !== prefs.timezone;

  const save = async () => {
    try {
      await store.updatePrefs(draft);
      await refresh();
      setMessage({
        error: false,
        text: 'Schedule saved. Upcoming lessons and reminders were rescheduled.',
      });
    } catch (e) {
      setMessage({ error: true, text: e instanceof Error ? e.message : 'Could not save' });
    }
  };

  return (
    <Screen>
      <Title>Settings</Title>
      {message ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 14,
            padding: 12,
            borderRadius: 6,
            backgroundColor: message.error ? t.accentSoft : t.successSoft,
          }}
        >
          <Sans style={{ fontSize: 14 }}>{message.text}</Sans>
        </View>
      ) : null}

      <Section title="Delivery">
        <ScheduleEditor value={draft} onChange={(p) => setDraft({ ...draft, ...p })} />
        {problem ? <Sans style={{ color: t.danger, fontSize: 13 }}>{problem}</Sans> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <Button label="Save schedule" disabled={!dirty || Boolean(problem)} onPress={save} />
          {dirty ? (
            <Button
              variant="ghost"
              label="Discard"
              onPress={() =>
                setDraft({
                  morningDeliveryTime: prefs.morningDeliveryTime,
                  eveningDeliveryTime: prefs.eveningDeliveryTime,
                  timezone: prefs.timezone,
                })
              }
            />
          ) : null}
        </View>
      </Section>

      <Section title="Notifications">
        <SwitchRow
          label="Lesson notifications"
          help={
            permission === 'unsupported'
              ? 'Not available on this platform.'
              : permission === 'denied'
                ? 'Notifications are turned off for Curio in your phone’s settings.'
                : 'A reminder with the headline and read time when each lesson arrives.'
          }
          value={notificationsOn && permission === 'granted'}
          disabled={permission === 'unsupported' || permission === 'denied'}
          onChange={async (on) => {
            const p = await setNotificationsOn(on);
            if (on && p !== 'granted')
              setMessage({
                error: true,
                text: 'Curio can’t send notifications without permission. Your lessons still wait on the Today screen.',
              });
          }}
        />
        {permission === 'denied' ? (
          <View style={{ alignItems: 'flex-start', marginTop: 10 }}>
            <Button
              small
              variant="secondary"
              label="Open phone settings"
              onPress={() => void openSystemSettings()}
            />
          </View>
        ) : null}
      </Section>

      <Section title="Appearance">
        <View
          style={{ flexDirection: 'row', gap: 8, paddingVertical: 14 }}
          accessibilityLabel="Theme"
        >
          {(['system', 'light', 'dark'] as const).map((th) => (
            <Chip
              key={th}
              label={th[0]!.toUpperCase() + th.slice(1)}
              selected={prefs.theme === th}
              onPress={() => void store.updatePrefs({ theme: th })}
            />
          ))}
        </View>
      </Section>

      <Section title="Account">
        {!supabaseConfig ? (
          <Sans muted style={{ paddingVertical: 14 }}>
            This build runs in guest mode, and your reading lives on this phone. See the README to
            enable accounts and sync.
          </Sans>
        ) : user ? (
          <View style={{ paddingVertical: 14, gap: 10 }}>
            <Sans style={{ fontFamily: fonts.sansSemibold }}>{user.email}</Sans>
            <Sans muted style={{ fontSize: 13 }}>
              {state.outbox.length
                ? `${state.outbox.length} change(s) waiting to sync`
                : state.sync.lastPulledAt
                  ? `Synced ${new Date(state.sync.lastPulledAt).toLocaleTimeString()}`
                  : 'Not synced yet'}
            </Sans>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button small variant="secondary" label="Sync now" onPress={() => void refresh()} />
              <Button
                small
                variant="ghost"
                label="Sign out"
                onPress={() => void supabase?.auth.signOut()}
              />
            </View>
          </View>
        ) : (
          <View style={{ paddingVertical: 14, gap: 10 }}>
            <Sans muted>
              Reading as a guest. Sign in to sync lessons, progress and your library across devices;
              your history comes with you.
            </Sans>
            <View style={{ alignItems: 'flex-start' }}>
              <Button label="Sign in or create account" onPress={() => router.push('/auth')} />
            </View>
          </View>
        )}
      </Section>

      <Section title="Profile">
        <Sans
          style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginTop: 14, marginBottom: 6 }}
        >
          Display name (optional)
        </Sans>
        <TextInput
          defaultValue={prefs.displayName ?? ''}
          maxLength={80}
          accessibilityLabel="Display name"
          onEndEditing={(e) =>
            void store.updatePrefs({ displayName: e.nativeEvent.text.trim() || null })
          }
          style={{
            borderWidth: 1,
            borderColor: t.rule,
            backgroundColor: t.surface,
            color: t.text,
            borderRadius: 6,
            paddingHorizontal: 12,
            minHeight: 44,
            fontFamily: fonts.sans,
            fontSize: 16,
          }}
        />
      </Section>
    </Screen>
  );
}
