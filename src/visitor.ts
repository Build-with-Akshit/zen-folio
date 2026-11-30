import type { ThemeId } from './types.js';

export interface VisitorInfo {
  os: string;
  terminal: string;
  node: string;
  theme: ThemeId;
}

/**
 * Collect strictly non-identifying runtime details for the local visitor panel.
 * Never reads os.hostname(), os.userInfo(), os.homedir(), or process.env.
 */
export function getVisitorInfo(cols: number, rows: number, theme: ThemeId): VisitorInfo {
  return {
    os: `${process.platform} ${process.arch}`,
    terminal: `${cols}×${rows}`,
    node: process.version,
    theme,
  };
}
