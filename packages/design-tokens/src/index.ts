/**
 * Curio design tokens.
 *
 * Derived from the Curio mockup canvas: an editorial palette of oxblood,
 * forest and mint on warm paper, with a parchment-on-ink dark mode and a
 * night-sky navy used only by the knowledge constellation.
 */

export const palette = {
  oxblood: {
    900: '#3F1013',
    800: '#561A1D',
    700: '#6B2226', // primary brand / buttons
    600: '#7E3330',
    500: '#984A44',
  },
  forest: {
    900: '#0B3A2C',
    800: '#0F4D3A', // deep green swatch
    600: '#3F6B57',
    500: '#4E7A64', // sage swatch
  },
  mint: { 300: '#BFEAD8', 100: '#E4F5EC' },
  blush: { 400: '#EFA9A4', 300: '#F5C2BD', 100: '#FBE4E1' },
  mauve: { 500: '#8C7A7A', 300: '#B9ABA8' },
  signal: { red: '#B3261E', amber: '#A86B12' },
  paper: {
    50: '#FFFBF5', // page
    100: '#FBF5EC', // canvas
    200: '#F3EBDD', // parchment surface
    300: '#E8DCC8', // rule lines
  },
  ink: {
    950: '#12100D', // dark page
    900: '#1B1815', // dark surface
    800: '#26221D',
    700: '#3A342D',
    500: '#6E655B',
    300: '#A79C8F',
  },
  night: { 950: '#0A1120', 900: '#0F1A2E', 800: '#17243D', star: '#F6E7C1' },
} as const;

export type ThemeName = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  rule: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  link: string;
  success: string;
  successSoft: string;
  danger: string;
  focus: string;
  quoteMark: string;
}

export const themes: Record<ThemeName, ThemeColors> = {
  light: {
    background: palette.paper[100],
    surface: palette.paper[50],
    surfaceMuted: palette.paper[200],
    text: palette.ink[950],
    textMuted: '#4B433B',
    textSubtle: palette.ink[500],
    rule: palette.paper[300],
    accent: palette.oxblood[700],
    accentText: palette.paper[50],
    accentSoft: palette.blush[100],
    link: palette.oxblood[700],
    success: palette.forest[800],
    successSoft: palette.mint[100],
    danger: palette.signal.red,
    focus: palette.forest[600],
    quoteMark: palette.oxblood[600],
  },
  dark: {
    background: palette.ink[950],
    surface: palette.ink[900],
    surfaceMuted: palette.ink[800],
    text: '#F1E8DA',
    textMuted: '#CDBFAE',
    textSubtle: palette.ink[300],
    rule: palette.ink[700],
    accent: palette.blush[400],
    accentText: palette.ink[950],
    accentSoft: '#3A2122',
    link: palette.blush[300],
    success: palette.mint[300],
    successSoft: '#163428',
    danger: '#F2867E',
    focus: palette.mint[300],
    quoteMark: palette.blush[400],
  },
};

export const fonts = {
  /** Headlines, article body and pull quotes. */
  serif:
    "'Newsreader Variable', 'Newsreader', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  /** Small caps labels, metadata, UI controls. */
  sans: "'Inter Variable', 'Inter', 'Helvetica Neue', Arial, system-ui, sans-serif",
} as const;

/** Type scale in px (rem = px / 16). */
export const typeScale = {
  kicker: { size: 11, lineHeight: 16, letterSpacing: 1.6, weight: 600 },
  meta: { size: 13, lineHeight: 20, letterSpacing: 0.2, weight: 500 },
  ui: { size: 15, lineHeight: 22, letterSpacing: 0, weight: 500 },
  body: { size: 19, lineHeight: 32, letterSpacing: 0, weight: 400 },
  bodyCompact: { size: 17, lineHeight: 28, letterSpacing: 0, weight: 400 },
  dek: { size: 21, lineHeight: 30, letterSpacing: 0, weight: 400 },
  h3: { size: 22, lineHeight: 28, letterSpacing: -0.1, weight: 600 },
  h2: { size: 28, lineHeight: 34, letterSpacing: -0.3, weight: 600 },
  h1: { size: 44, lineHeight: 50, letterSpacing: -0.8, weight: 500 },
  display: { size: 56, lineHeight: 60, letterSpacing: -1.2, weight: 500 },
  pullQuote: { size: 26, lineHeight: 36, letterSpacing: -0.2, weight: 400 },
} as const;

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64, 9: 96 } as const;

export const radii = { none: 0, sm: 4, md: 8, lg: 14, pill: 999 } as const;

export const shadows = {
  card: '0 1px 2px rgba(27,24,21,0.06), 0 8px 24px -12px rgba(27,24,21,0.18)',
  popup: '0 24px 60px -20px rgba(18,16,13,0.45), 0 2px 6px rgba(18,16,13,0.12)',
  focusRing: `0 0 0 3px ${palette.paper[50]}, 0 0 0 5px ${palette.forest[600]}`,
} as const;

export const layout = {
  /** Comfortable measure for article prose (~68 characters). */
  readingWidth: 680,
  wideWidth: 960,
  pageWidth: 1200,
  popup: { width: 420, height: 560, expandedWidth: 760, expandedHeight: 860 },
} as const;

/** Aspect ratios used by editorial imagery. */
export const imageRatios = { hero: 16 / 9, card: 4 / 3, inline: 3 / 2, portrait: 4 / 5 } as const;

export const motion = {
  fast: 120,
  base: 200,
  slow: 360,
  easing: 'cubic-bezier(0.2, 0.0, 0, 1)',
} as const;

/** Accent colour per top-level domain; used for kickers and constellation clusters. */
export const domainColors: Record<string, string> = {
  history: '#B5652B',
  'current-affairs': '#7E3330',
  'political-science': '#5B4A8B',
  philosophy: '#3F6B57',
  religion: '#8A6A2F',
  'computer-science': '#2F6690',
  'artificial-intelligence': '#227C7C',
  'physics-mathematics': '#3D5A98',
  'psychology-sociology': '#A0476B',
  linguistics: '#6E7F2D',
  'art-culture': '#B0413E',
  'geography-anthropology': '#5E7B3B',
  curiosities: '#8C7A7A',
};

/** CSS custom properties for a theme, for DOM platforms (web + desktop). */
export function cssVariables(theme: ThemeName): Record<string, string> {
  const c = themes[theme];
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(c)) {
    out[`--c-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`] = value;
  }
  out['--font-serif'] = fonts.serif;
  out['--font-sans'] = fonts.sans;
  out['--reading-width'] = `${layout.readingWidth}px`;
  out['--shadow-card'] = shadows.card;
  out['--shadow-popup'] = shadows.popup;
  return out;
}

/** Render both themes as a CSS string (`:root` light, `[data-theme=dark]` dark). */
export function cssVariableSheet(): string {
  const block = (sel: string, t: ThemeName) =>
    `${sel}{${Object.entries(cssVariables(t))
      .map(([k, v]) => `${k}:${v}`)
      .join(';')}}`;
  return [
    block(':root', 'light'),
    block('[data-theme="dark"]', 'dark'),
    `@media (prefers-color-scheme: dark){${block(':root:not([data-theme="light"])', 'dark')}}`,
  ].join('\n');
}
