import { deviceTimeZone } from '@curio/scheduling';
import { DEFAULT_EVENING_TIME, DEFAULT_MORNING_TIME } from '@curio/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { ScheduleEditor, scheduleProblem } from '../src/components/ScheduleEditor';
import {
  Button,
  Kicker,
  Loading,
  Sans,
  Screen,
  Serif,
  SwitchRow,
  Title,
  useAppTheme,
} from '../src/components/ui';
import { useCurio, useStoreState } from '../src/curio';
import { fonts } from '../src/theme';

export default function WelcomeScreen() {
  const { store, setNotificationsOn, refresh } = useCurio();
  const state = useStoreState(store);
  const t = useAppTheme();
  const [name, setName] = useState(state?.prefs.displayName ?? '');
  const [schedule, setSchedule] = useState({
    morningDeliveryTime: DEFAULT_MORNING_TIME,
    eveningDeliveryTime: DEFAULT_EVENING_TIME,
    timezone: deviceTimeZone(),
  });
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  if (!store || !state) return <Loading />;
  const problem = scheduleProblem(schedule);

  const finish = async () => {
    setError(null);
    try {
      await store.updatePrefs({ ...schedule, displayName: name.trim() || null, onboarded: true });
      // The OS permission prompt appears here, after the user chose to be notified.
      if (notify) await setNotificationsOn(true);
      await refresh();
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    }
  };

  return (
    <Screen>
      <Kicker>Welcome</Kicker>
      <Title style={{ marginTop: 6 }}>Two lessons a day. Nothing more.</Title>
      <Serif
        style={{
          fontFamily: fonts.serifItalic,
          fontSize: 19,
          lineHeight: 28,
          color: t.textMuted,
          marginTop: 12,
        }}
      >
        Each morning and evening Curio sends one short, carefully sourced reading: history one day,
        linguistics or physics the next. You never pick the topic. That’s the point.
      </Serif>
      <Sans
        style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginTop: 24, marginBottom: 6 }}
      >
        What should we call you? (optional)
      </Sans>
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={80}
        autoComplete="given-name"
        accessibilityLabel="Your name (optional)"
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
      <Sans style={{ fontFamily: fonts.sansSemibold, marginTop: 22 }}>
        When should your lessons arrive?
      </Sans>
      <ScheduleEditor value={schedule} onChange={(p) => setSchedule({ ...schedule, ...p })} />
      {problem ? <Sans style={{ color: t.danger, fontSize: 13 }}>{problem}</Sans> : null}
      <SwitchRow
        label="Notify me when a lesson arrives"
        help="Your phone will ask for permission next."
        value={notify}
        onChange={setNotify}
      />
      {error ? <Sans style={{ color: t.danger, marginTop: 10 }}>{error}</Sans> : null}
      <View style={{ marginTop: 22, alignItems: 'flex-start' }}>
        <Button label="Start reading" disabled={Boolean(problem)} onPress={finish} />
      </View>
    </Screen>
  );
}
