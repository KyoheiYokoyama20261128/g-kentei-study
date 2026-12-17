import { describe, expect, it } from 'vitest';
import tokensCss from './tokens.css?raw';

/**
 * 文字の色が背景に対して 4.5:1 以上あるか（ライト・ダークの両方。design.md 5.4）。
 * 色を変えたらこのテストで確かめる
 */

/** 文字の色と、その文字を置く背景の組み合わせ */
const TEXT_ON_BACKGROUND: ReadonlyArray<readonly [text: string, background: string]> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-pressed'],
  ['text', 'accent-soft'],
  ['text', 'danger-soft'],
  ['text', 'warning-soft'],
  ['text-muted', 'bg'],
  ['text-muted', 'surface'],
  ['text-muted', 'surface-pressed'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-strong'],
  ['on-header', 'header'],
  ['bookmark', 'header'],
  ['accent', 'surface'],
  ['accent', 'bg'],
  ['accent-strong', 'surface'],
  ['accent-strong', 'bg'],
  ['accent-strong', 'accent-soft'],
  ['on-danger', 'danger'],
  ['danger', 'surface'],
  ['danger', 'danger-soft'],
  ['warning', 'surface'],
  ['warning', 'warning-soft'],
  ['text', 'success-soft'],
  ['success', 'surface'],
  ['success', 'bg'],
  ['success', 'success-soft'],
  ['danger', 'bg'],
];

const MIN_CONTRAST = 4.5;

function colorsIn(block: string): Map<string, string> {
  return new Map([...block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1] ?? '', m[2] ?? '']));
}

function themes(): { light: Map<string, string>; dark: Map<string, string> } {
  const lightStart = tokensCss.indexOf(':root {');
  const light = colorsIn(tokensCss.slice(lightStart, tokensCss.indexOf('}', lightStart)));
  const dark = colorsIn(tokensCss.slice(tokensCss.indexOf('@media (prefers-color-scheme: dark)')));
  return { light, dark };
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('tokens.css の色', () => {
  it('計算が正しい（白と黒は 21:1）', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });

  for (const theme of ['light', 'dark'] as const) {
    it(`${theme}: 文字の色は背景に対して ${MIN_CONTRAST}:1 以上`, () => {
      const colors = themes()[theme];
      for (const [text, background] of TEXT_ON_BACKGROUND) {
        const t = colors.get(text);
        const b = colors.get(background);
        expect(t, `${theme} の --color-${text}`).toBeDefined();
        expect(b, `${theme} の --color-${background}`).toBeDefined();
        expect(contrast(t!, b!), `${theme}: ${text} on ${background}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
      }
    });
  }

  it('ダークモードでも、ライトの色をすべて定義し直している', () => {
    const { light, dark } = themes();
    expect([...dark.keys()].sort()).toEqual([...light.keys()].sort());
  });
});
