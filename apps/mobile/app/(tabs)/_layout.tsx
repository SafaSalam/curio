import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { useAppTheme } from '../../src/components/ui';
import { fonts } from '../../src/theme';

const glyph = (g: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return (
      <Text
        style={{ color, fontSize: 18 }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {g}
      </Text>
    );
  };

export default function TabsLayout() {
  const t = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textSubtle,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.rule },
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: glyph('☼') }} />
      <Tabs.Screen name="library" options={{ title: 'Library', tabBarIcon: glyph('❑') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: glyph('⚙') }} />
    </Tabs>
  );
}
