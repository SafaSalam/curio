import { deviceTimeZone } from '@curio/scheduling';
import type { Schedule } from '../schedule-rules';
import { TextInput, View } from 'react-native';
import { fonts } from '../theme';
import { Button, Sans, useAppTheme } from './ui';

export { scheduleProblem, type Schedule } from '../schedule-rules';

export function ScheduleEditor({
  value,
  onChange,
}: {
  value: Schedule;
  onChange: (patch: Partial<Schedule>) => void;
}) {
  const t = useAppTheme();
  const device = deviceTimeZone();
  const input = {
    borderWidth: 1,
    borderColor: t.rule,
    backgroundColor: t.surface,
    color: t.text,
    borderRadius: 6,
    paddingHorizontal: 12,
    minHeight: 44,
    fontFamily: fonts.sans,
    fontSize: 16,
  };
  return (
    <View style={{ gap: 14, paddingVertical: 14 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Sans style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginBottom: 6 }}>
            Morning lesson
          </Sans>
          <TextInput
            style={input}
            value={value.morningDeliveryTime}
            onChangeText={(v) => onChange({ morningDeliveryTime: v.trim() })}
            placeholder="09:00"
            placeholderTextColor={t.textSubtle}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            accessibilityLabel="Morning lesson time, 24-hour"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Sans style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginBottom: 6 }}>
            Evening lesson
          </Sans>
          <TextInput
            style={input}
            value={value.eveningDeliveryTime}
            onChangeText={(v) => onChange({ eveningDeliveryTime: v.trim() })}
            placeholder="19:00"
            placeholderTextColor={t.textSubtle}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            accessibilityLabel="Evening lesson time, 24-hour"
          />
        </View>
      </View>
      <View>
        <Sans style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginBottom: 6 }}>
          Timezone
        </Sans>
        <TextInput
          style={input}
          value={value.timezone}
          onChangeText={(v) => onChange({ timezone: v.trim() })}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Timezone"
        />
        {value.timezone !== device ? (
          <View style={{ alignItems: 'flex-start', marginTop: 6 }}>
            <Button
              small
              variant="ghost"
              label={`Use this phone’s timezone (${device})`}
              onPress={() => onChange({ timezone: device })}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
