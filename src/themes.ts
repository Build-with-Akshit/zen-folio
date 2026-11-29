import type { Theme, ThemeId } from './types.js';

export const THEME_ORDER: readonly ThemeId[] = ['cyber-zen', 'matrix', 'breach'];

export const THEMES: Record<ThemeId, Theme> = {
  'cyber-zen': {
    id: 'cyber-zen',
    name: 'CYBER-ZEN',
    primary: 'cyanBright',
    secondary: 'greenBright',
    accent: 'yellowBright',
    muted: 'gray',
    success: 'green',
    danger: 'redBright',
    border: 'cyanBright',
    text: 'white',
  },
  matrix: {
    id: 'matrix',
    name: 'MATRIX',
    primary: 'green',
    secondary: 'greenBright',
    accent: 'white',
    muted: 'gray',
    success: 'greenBright',
    danger: 'red',
    border: 'green',
    text: 'white',
  },
  breach: {
    id: 'breach',
    name: 'BREACH',
    primary: 'redBright',
    secondary: 'yellowBright',
    accent: 'white',
    muted: 'gray',
    success: 'green',
    danger: 'redBright',
    border: 'redBright',
    text: 'white',
  },
};

export function getTheme(id: ThemeId): Theme {
  return THEMES[id];
}

export function getNextThemeId(current: ThemeId): ThemeId {
  const index = THEME_ORDER.indexOf(current);
  const nextIndex = (index + 1) % THEME_ORDER.length;
  return THEME_ORDER[nextIndex] ?? 'cyber-zen';
}
