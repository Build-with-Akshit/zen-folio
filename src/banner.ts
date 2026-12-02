import process from 'node:process';
import type { Theme } from './types.js';

export const AKSHIT_ASCII = [
  ' █████╗ ██╗  ██╗███████╗██╗  ██╗██╗████████╗',
  '██╔══██╗██║ ██╔╝██╔════╝██║  ██║██║╚══██╔══╝',
  '███████║█████╔╝ ███████╗███████║██║   ██║',
  '██╔══██║██╔═██╗ ╚════██║██╔══██║██║   ██║',
  '██║  ██║██║  ██╗███████║██║  ██║██║   ██║',
  '╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝   ╚═╝',
] as const;

export const STANDARD_BANNER_WIDTH = 44;
export const STANDARD_BANNER_HEIGHT = 6;
const FULL_PAD_X = 2;
const FULL_PAD_Y = 1;
export const FULL_BANNER_WIDTH = STANDARD_BANNER_WIDTH + FULL_PAD_X * 2;
export const FULL_BANNER_HEIGHT = STANDARD_BANNER_HEIGHT + FULL_PAD_Y * 2;

const RIGHT_GAP = 2;
const MIN_RIGHT_COL_STANDARD = 22;
const MIN_RIGHT_COL_FULL = 38;
const GRADIENT_STEPS = 10;
const HALO_CUTOFF = 0.08;
const HALO_MIN_VISIBLE = 0.018;
const HALO_SIGMA = 1.75;

export type BannerTier = 'wordmark' | 'standard' | 'full';
type CellKind = 'core' | 'rim' | 'empty';
type Rgb = readonly [number, number, number];

export interface BannerSpan {
  text: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
}

export interface BannerPalette {
  from: Rgb;
  to: Rgb;
  rim: Rgb;
  highlight: Rgb;
  glow: Rgb;
  glowMax: number;
  trace: Rgb;
  traceDim: Rgb;
  hasTraces: boolean;
}

export interface BannerBudgetInput {
  viewportWidth: number;
  viewportHeight: number;
  mediumMode: boolean;
  showMonths: boolean;
}

const WHITE: Rgb = [255, 255, 255];
const DEFAULT_BG_DARK: Rgb = [12, 12, 12];
const VSCODE_BG_DARK: Rgb = [30, 30, 30];

// ANSI 16-color token approximations aligned with src/themes.ts palettes.
const NAMED_TOKEN_RGB: Record<string, Rgb> = {
  black: [12, 12, 12],
  red: [204, 34, 51],
  redBright: [243, 72, 92],
  green: [0, 204, 51],
  greenBright: [130, 255, 145],
  yellow: [215, 175, 55],
  yellowBright: [249, 226, 175],
  cyan: [30, 150, 168],
  cyanBright: [137, 220, 235],
  white: [255, 255, 255],
  gray: [108, 112, 134],
};

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function toHex([r, g, b]: Rgb): string {
  return (
    '#' +
    r.toString(16).padStart(2, '0') +
    g.toString(16).padStart(2, '0') +
    b.toString(16).padStart(2, '0')
  );
}

function parseColorToken(token: string, fallback: Rgb): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(token.trim());
  if (hex) {
    const raw = hex[1]!;
    return [
      Number.parseInt(raw.slice(0, 2), 16),
      Number.parseInt(raw.slice(2, 4), 16),
      Number.parseInt(raw.slice(4, 6), 16),
    ];
  }
  return NAMED_TOKEN_RGB[token] ?? fallback;
}

/**
 * Determine whether the output stream can safely render 24-bit truecolor hex ANSI codes.
 */
export function supportsTruecolor(
  stdout?: Pick<NodeJS.WriteStream, 'isTTY'> & { getColorDepth?: (env?: NodeJS.ProcessEnv) => number },
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (Boolean(env.NO_COLOR) || env.FORCE_COLOR === '0') {
    return false;
  }
  // macOS Terminal.app supports at most 256 colors unless explicitly overridden.
  if (env.TERM_PROGRAM === 'Apple_Terminal' && env.COLORTERM !== 'truecolor' && env.COLORTERM !== '24bit') {
    return false;
  }
  if (typeof stdout?.getColorDepth === 'function') {
    return stdout.getColorDepth(env) >= 24;
  }
  return (
    env.COLORTERM === 'truecolor' ||
    env.COLORTERM === '24bit' ||
    Boolean(env.WT_SESSION) ||
    env.TERM_PROGRAM === 'vscode'
  );
}

/**
 * Select the hero banner tier strictly from remaining inner viewport width and height budgets.
 */
export function selectBannerTier(budget: BannerBudgetInput): BannerTier {
  const heatmapRows = 1 + (budget.showMonths ? 2 : 0) + 7;
  const belowHeroRows = 2 /* stats + divider */ + heatmapRows + 1 /* status line */;
  const extraHeroRows = budget.mediumMode ? 1 : 0;
  const availableLogoRows = budget.viewportHeight - belowHeroRows - extraHeroRows;

  // Full tier reserves 1 extra row so stats/heatmap never collide with the trace padding rows.
  const canFitFullWidth =
    !budget.mediumMode &&
    budget.viewportWidth >= FULL_BANNER_WIDTH + RIGHT_GAP + MIN_RIGHT_COL_FULL;
  const canFitFullHeight = availableLogoRows >= FULL_BANNER_HEIGHT + 1;
  if (canFitFullWidth && canFitFullHeight) {
    return 'full';
  }

  const canFitStandardWidth =
    budget.viewportWidth >= STANDARD_BANNER_WIDTH + RIGHT_GAP + MIN_RIGHT_COL_STANDARD;
  const canFitStandardHeight = availableLogoRows >= STANDARD_BANNER_HEIGHT;
  if (canFitStandardWidth && canFitStandardHeight) {
    return 'standard';
  }

  return 'wordmark';
}

/**
 * Derive banner gradient, rim, halo, and trace colors directly from active src/themes.ts tokens.
 */
export function resolveBannerPalette(theme: Theme, baseBg: Rgb = DEFAULT_BG_DARK): BannerPalette {
  const primaryRgb = parseColorToken(theme.primary, [137, 220, 235]);
  const secondaryRgb = parseColorToken(theme.secondary, [166, 227, 161]);
  const accentRgb = parseColorToken(theme.accent, [249, 226, 175]);
  const navActiveRgb = parseColorToken(theme.navActive, secondaryRgb);
  const navBgRgb = parseColorToken(theme.navBg, [49, 50, 68]);

  if (theme.id === 'matrix') {
    const trace = lerpRgb(secondaryRgb, accentRgb, 0.35);
    return {
      from: lerpRgb(secondaryRgb, accentRgb, 0.35),
      to: primaryRgb,
      rim: lerpRgb(navBgRgb, primaryRgb, 0.42),
      highlight: [215, 255, 220],
      glow: secondaryRgb,
      glowMax: 0.15,
      trace,
      traceDim: lerpRgb(trace, baseBg, 0.45),
      hasTraces: false,
    };
  }

  if (theme.id === 'breach') {
    // Keep Breach saturated scarlet-crimson (never blend white into red, which turns pink).
    return {
      from: lerpRgb(primaryRgb, [255, 64, 72], 0.45),
      to: primaryRgb,
      rim: lerpRgb(navBgRgb, primaryRgb, 0.35),
      highlight: lerpRgb(primaryRgb, [255, 108, 88], 0.5),
      glow: primaryRgb,
      glowMax: 0,
      trace: accentRgb,
      traceDim: lerpRgb(accentRgb, baseBg, 0.45),
      hasTraces: false,
    };
  }

  // Cyber-Zen default: Mint (navActive) -> Cyan (primary), gold traces (accent).
  return {
    from: navActiveRgb,
    to: primaryRgb,
    rim: lerpRgb(primaryRgb, [8, 36, 48], 0.6),
    highlight: WHITE,
    glow: [34, 211, 238],
    glowMax: 0.2,
    trace: accentRgb,
    traceDim: lerpRgb(accentRgb, baseBg, 0.45),
    hasTraces: true,
  };
}

function getArtChar(r: number, c: number, padX: number, padY: number): string {
  const row = AKSHIT_ASCII[r - padY];
  if (!row) return ' ';
  const col = c - padX;
  if (col < 0 || col >= STANDARD_BANNER_WIDTH) return ' ';
  return row[col] ?? ' ';
}

function classifyCell(ch: string): CellKind {
  if (ch === '█') return 'core';
  if (ch !== ' ') return 'rim';
  return 'empty';
}

function buildTraceRow(width: number, seed: number, top: boolean): string {
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const nodes = ['○', '•', top ? '┴' : '┬', '┼'];
  let line = top ? '╭' : '╰';
  while (line.length < width - 1) {
    const run = 2 + Math.floor(nextRand() * 6);
    line += '─'.repeat(Math.min(run, width - 1 - line.length));
    if (line.length < width - 1) {
      line += nodes[Math.floor(nextRand() * nodes.length)]!;
    }
  }
  return line.slice(0, width - 1) + (top ? '╮' : '╯');
}

function computeHaloMatrix(rows: number, cols: number, padX: number, padY: number): number[][] {
  const intensity = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const kind = classifyCell(getArtChar(r, c, padX, padY));
      const weight = kind === 'core' ? 1 : kind === 'rim' ? 0.55 : 0;
      if (weight === 0) continue;

      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -4; dc <= 4; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
          // Vertical cell height is roughly 2x horizontal width.
          const d2 = dc * dc + (dr * 2) * (dr * 2);
          intensity[rr]![cc]! += weight * Math.exp(-d2 / (2 * HALO_SIGMA * HALO_SIGMA));
        }
      }
    }
  }
  return intensity;
}

export interface RenderBannerOptions {
  theme: Theme;
  tier: 'standard' | 'full';
  truecolor: boolean;
  noColor: boolean;
  noGlow: boolean;
  shimmerCenter?: number;
  termProgram?: string;
}

/**
 * Build merged styled span rows for AKSHIT_ASCII using Ink hex/theme tokens (no raw ANSI).
 */
export function buildBannerRows(opts: RenderBannerOptions): BannerSpan[][] {
  const { theme, tier, truecolor, noColor, noGlow, shimmerCenter } = opts;
  const flatMode = noColor || !truecolor;

  if (flatMode) {
    return AKSHIT_ASCII.map((line) => [
      {
        text: line,
        fg: noColor ? undefined : theme.primary,
        bold: !noColor,
      },
    ]);
  }

  // Heuristic for VS Code integrated terminal default dark background (#1E1E1E) vs WT (#0C0C0C).
  const isVscode = (opts.termProgram ?? process.env.TERM_PROGRAM) === 'vscode';
  const baseBg = isVscode ? VSCODE_BG_DARK : DEFAULT_BG_DARK;
  const palette = resolveBannerPalette(theme, baseBg);

  const allowGlow = tier === 'full' && !noGlow && palette.glowMax > 0;
  const allowTraces = tier === 'full' && palette.hasTraces;
  const includePadding = tier === 'full' && (allowGlow || allowTraces);

  const padX = includePadding ? FULL_PAD_X : 0;
  const padY = includePadding ? FULL_PAD_Y : 0;
  const rows = STANDARD_BANNER_HEIGHT + padY * 2;
  const cols = STANDARD_BANNER_WIDTH + padX * 2;

  const haloIntensity = allowGlow ? computeHaloMatrix(rows, cols, padX, padY) : null;
  const topTrace = allowTraces ? buildTraceRow(cols, 11, true) : null;
  const bottomTrace = allowTraces ? buildTraceRow(cols, 29, false) : null;

  const output: BannerSpan[][] = [];

  for (let r = 0; r < rows; r++) {
    const rowSpans: BannerSpan[] = [];
    const traceRow =
      allowTraces && r === 0
        ? topTrace
        : allowTraces && r === rows - 1
          ? bottomTrace
          : null;

    for (let c = 0; c < cols; c++) {
      let bgHex: string | undefined;
      if (haloIntensity) {
        const raw = clamp01((haloIntensity[r]?.[c] ?? 0) * 0.24);
        const norm = clamp01((raw - HALO_CUTOFF) / (1 - HALO_CUTOFF));
        // Smooth fade-to-zero curve keeps 1-2 cell aura visible while dropping outer corners.
        const alpha = Math.pow(norm, 0.85) * palette.glowMax;
        if (alpha >= HALO_MIN_VISIBLE) {
          const quantizedAlpha = Math.round(alpha * 40) / 40;
          bgHex = toHex(lerpRgb(baseBg, palette.glow, quantizedAlpha));
        }
      }

      if (traceRow) {
        const ch = traceRow[c] ?? ' ';
        const isWire = '─╭╮╰╯'.includes(ch);
        const fgHex = ch === ' ' ? undefined : toHex(isWire ? palette.traceDim : palette.trace);
        pushMergedSpan(rowSpans, { text: ch, fg: fgHex, bg: bgHex, bold: false });
        continue;
      }

      const ch = getArtChar(r, c, padX, padY);
      const kind = classifyCell(ch);
      if (kind === 'empty') {
        pushMergedSpan(rowSpans, { text: ch, bg: bgHex });
        continue;
      }

      const rawT =
        clamp01((c - padX) / STANDARD_BANNER_WIDTH) * 0.75 +
        clamp01((r - padY) / STANDARD_BANNER_HEIGHT) * 0.25;
      const quantizedT = Math.round(rawT * GRADIENT_STEPS) / GRADIENT_STEPS;

      let rgb: Rgb;
      if (kind === 'core') {
        const verticalGlow = 0.26 * (1 - clamp01((r - padY) / (STANDARD_BANNER_HEIGHT - 1)));
        rgb = lerpRgb(lerpRgb(palette.from, palette.to, quantizedT), palette.highlight, verticalGlow);
      } else {
        rgb = lerpRgb(palette.rim, palette.to, quantizedT * 0.35);
      }

      if (shimmerCenter !== undefined) {
        const rawBoost = clamp01(1 - Math.abs(c - shimmerCenter) / 6);
        const boost = Math.round(rawBoost * 8) / 8;
        if (boost > 0.04) {
          rgb = lerpRgb(rgb, WHITE, 0.72 * boost);
        }
      }

      pushMergedSpan(rowSpans, {
        text: ch,
        fg: toHex(rgb),
        bg: bgHex,
        bold: kind === 'core',
      });
    }

    // Trim trailing unstyled spaces on standard/unpadded rows so plain text lines stay exact.
    if (!includePadding) {
      trimTrailingPlainSpaces(rowSpans);
    }
    output.push(rowSpans);
  }

  return output;
}

function pushMergedSpan(spans: BannerSpan[], next: BannerSpan): void {
  const prev = spans[spans.length - 1];
  if (
    prev &&
    prev.fg === next.fg &&
    prev.bg === next.bg &&
    Boolean(prev.bold) === Boolean(next.bold)
  ) {
    prev.text += next.text;
  } else {
    spans.push(next);
  }
}

function trimTrailingPlainSpaces(spans: BannerSpan[]): void {
  while (spans.length > 0) {
    const last = spans[spans.length - 1]!;
    if (last.bg || !/^\s+$/.test(last.text)) {
      if (!last.bg) {
        last.text = last.text.replace(/\s+$/, '');
      }
      break;
    }
    spans.pop();
  }
}
