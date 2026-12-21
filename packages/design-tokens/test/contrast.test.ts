import { describe, expect, it } from 'vitest';
import { themes, type ThemeName } from '../src/index';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

describe.each(['light', 'dark'] as ThemeName[])('%s theme contrast (WCAG AA)', (name) => {
  const t = themes[name];
  it('body text on background ≥ 7:1', () =>
    expect(contrast(t.text, t.background)).toBeGreaterThanOrEqual(7));
  it('muted text on background ≥ 4.5:1', () =>
    expect(contrast(t.textMuted, t.background)).toBeGreaterThanOrEqual(4.5));
  it('subtle text on surface ≥ 4.5:1', () =>
    expect(contrast(t.textSubtle, t.surface)).toBeGreaterThanOrEqual(4.5));
  it('button text on accent ≥ 4.5:1', () =>
    expect(contrast(t.accentText, t.accent)).toBeGreaterThanOrEqual(4.5));
  it('links on background ≥ 4.5:1', () =>
    expect(contrast(t.link, t.background)).toBeGreaterThanOrEqual(4.5));
});
