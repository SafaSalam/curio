import { heroSvg } from '@curio/content';
import type { ReactNode } from 'react';
import { useId, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { useCurio, useStoreState } from '../curio';
import { fonts, useTheme, type Theme } from '../theme';

export function useAppTheme(): Theme {
  const { store } = useCurio();
  const state = useStoreState(store);
  return useTheme(state?.prefs.theme ?? 'system');
}

type TextProps = {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  accessibilityRole?: 'header' | 'text' | 'link';
};

export function Serif({ children, style, ...rest }: TextProps) {
  const t = useAppTheme();
  return (
    <Text
      style={[{ fontFamily: fonts.serif, color: t.text, fontSize: 18, lineHeight: 28 }, style]}
      maxFontSizeMultiplier={1.6}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Sans({ children, style, muted, ...rest }: TextProps & { muted?: boolean }) {
  const t = useAppTheme();
  return (
    <Text
      style={[
        {
          fontFamily: fonts.sans,
          color: muted ? t.textMuted : t.text,
          fontSize: 15,
          lineHeight: 22,
        },
        style,
      ]}
      maxFontSizeMultiplier={1.6}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Kicker({ children, color }: { children: ReactNode; color?: string }) {
  const t = useAppTheme();
  return (
    <Text
      style={{
        fontFamily: fonts.sansSemibold,
        fontSize: 11,
        letterSpacing: 1.4,
        textTransform: 'uppercase',
        color: color ?? t.accent,
      }}
    >
      {children}
    </Text>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Serif
      accessibilityRole="header"
      style={[
        { fontFamily: fonts.serifMedium, fontSize: 36, lineHeight: 40, letterSpacing: -0.6 },
        style,
      ]}
    >
      {children}
    </Serif>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  accessibilityLabel,
  small,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  accessibilityLabel?: string;
  small?: boolean;
}) {
  const t = useAppTheme();
  const bg = variant === 'primary' ? t.accent : 'transparent';
  const fg = variant === 'primary' ? t.accentText : t.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && { minHeight: 36, paddingHorizontal: 14 },
        {
          backgroundColor: bg,
          borderColor: variant === 'secondary' ? t.rule : 'transparent',
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={{ fontFamily: fonts.sansSemibold, fontSize: small ? 14 : 15, color: fg }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        minHeight: 34,
        justifyContent: 'center',
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? t.text : t.rule,
        backgroundColor: selected ? t.text : 'transparent',
      }}
    >
      <Text
        style={{
          fontFamily: fonts.sansMedium,
          fontSize: 13,
          color: selected ? t.background : t.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SwitchRow({
  label,
  help,
  value,
  onChange,
  disabled,
}: {
  label: string;
  help?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const t = useAppTheme();
  return (
    <View style={[styles.row, { borderBottomColor: t.rule }]}>
      <View style={{ flex: 1, paddingRight: 16 }}>
        <Sans style={{ fontFamily: fonts.sansSemibold }}>{label}</Sans>
        {help ? (
          <Sans muted style={{ fontSize: 13, lineHeight: 18, marginTop: 2 }}>
            {help}
          </Sans>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: t.accent, false: t.rule }}
        thumbColor={t.surface}
        ios_backgroundColor={t.rule}
      />
    </View>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useAppTheme();
  return (
    <View style={{ marginTop: 28 }}>
      <Serif
        accessibilityRole="header"
        style={{
          fontFamily: fonts.serifMedium,
          fontSize: 24,
          lineHeight: 30,
          paddingBottom: 10,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: t.rule,
        }}
      >
        {title}
      </Serif>
      {children}
    </View>
  );
}

export function Screen({
  children,
  scroll = true,
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const t = useAppTheme();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: t.background }}
      edges={['top', 'left', 'right']}
    >
      {scroll ? (
        <ScrollView contentContainerStyle={[{ padding: 20, paddingBottom: 48 }, contentStyle]}>
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  const t = useAppTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
        backgroundColor: t.background,
      }}
      accessibilityLabel={label}
    >
      <ActivityIndicator color={t.accent} />
    </View>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ paddingVertical: 36, alignItems: 'center' }}>
      <Serif style={{ fontFamily: fonts.serifMedium, fontSize: 22, textAlign: 'center' }}>
        {title}
      </Serif>
      {children ? (
        <Sans muted style={{ textAlign: 'center', marginTop: 6 }}>
          {children}
        </Sans>
      ) : null}
    </View>
  );
}

/** Generative cover art, drawn on-device so it works offline. */
export function Hero({
  slug,
  domain,
  height,
  radius = 8,
  label,
}: {
  slug: string;
  domain: string;
  height: number;
  radius?: number;
  label?: string;
}) {
  // Scope gradient ids to this instance: two copies of one hero must not share ids.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const xml = useMemo(
    () =>
      heroSvg(slug, domain)
        .replace(/id="([^"]+)"/g, `id="$1-${uid}"`)
        .replace(/url\(#([^)]+)\)/g, `url(#$1-${uid})`),
    [slug, domain, uid],
  );
  return (
    <View
      style={{ height, borderRadius: radius, overflow: 'hidden' }}
      accessible={Boolean(label)}
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
