import { domainColors, palette, themes, type ThemeColors } from '@curio/design-tokens';
import { useColorScheme } from 'react-native';
import type { LocalPrefs } from '@curio/database';

export { domainColors, palette };

export const fonts = {
  serif: 'Newsreader_400Regular',
  serifMedium: 'Newsreader_500Medium',
  serifSemibold: 'Newsreader_600SemiBold',
  serifItalic: 'Newsreader_400Regular_Italic',
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
} as const;

export type Theme = ThemeColors & { dark: boolean };

export function useTheme(pref: LocalPrefs['theme'] = 'system'): Theme {
  const system = useColorScheme();
  const dark = pref === 'dark' || (pref === 'system' && system === 'dark');
  return { ...(dark ? themes.dark : themes.light), dark };
}
