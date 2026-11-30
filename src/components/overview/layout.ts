import { displayWidth, splitGraphemes } from '../../textWrap.js';
import type { Project } from '../../types.js';

export interface OverviewLayout {
  cols: number;
  rows: number;
  viewportWidth: number;
  viewportHeight: number;
  showBanner: boolean;
  showVisitor: boolean;
  visitorAsStrip: boolean;
  heatmapWeeks: number;
  maxRepos: number;
  heatmapDays: readonly ('Mon' | 'Wed' | 'Fri')[];
  showMonths: boolean;
}

/**
 * Compute responsive Overview layout zones for terminal sizes from 80x22 to 128x34+.
 */
export function getOverviewLayout(
  cols: number,
  rows: number,
  viewportWidth: number,
  viewportHeight: number
): OverviewLayout {
  const showBanner = cols >= 100 && rows >= 26;
  const showVisitor = cols >= 95 && rows >= 24;
  // On 128+ cols (viewportWidth >= 96), [ASCII | Identity | Visitor] fit in 3 side-by-side columns.
  // On medium 95..123 cols (e.g. 100x30), place Visitor as a compact strip below ASCII + Identity.
  const visitorAsStrip = showVisitor && showBanner && viewportWidth < 96;
  const heatmapWeeks = cols >= 120 ? 26 : cols >= 95 ? 20 : 14;
  const maxRepos = rows >= 28 ? 4 : 3;
  const heatmapDays = rows >= 26 ? (['Mon', 'Wed', 'Fri'] as const) : (['Mon', 'Fri'] as const);
  const showMonths = cols >= 100;

  return {
    cols,
    rows,
    viewportWidth,
    viewportHeight,
    showBanner,
    showVisitor,
    visitorAsStrip,
    heatmapWeeks,
    maxRepos,
    heatmapDays,
    showMonths,
  };
}

/**
 * Truncate string safely by grapheme displayWidth (with optional trailing ellipsis).
 */
export function fitText(text: string, maxCols: number, withEllipsis = false): string {
  if (maxCols <= 0) return '';
  if (displayWidth(text) <= maxCols) return text;

  const budget = withEllipsis && maxCols > 1 ? maxCols - 1 : maxCols;
  let out = '';
  let w = 0;
  for (const g of splitGraphemes(text)) {
    const gw = displayWidth(g);
    if (w + gw > budget) break;
    out += g;
    w += gw;
  }
  return withEllipsis && maxCols > 1 ? `${out}…` : out;
}

/**
 * Match a GitHub repository name against portfolio projects for Enter deep-dive jump.
 */
export function matchProjectForRepo(repoName: string, projects: Project[]): Project | undefined {
  const target = repoName.trim().toLowerCase();
  if (!target) return undefined;

  return projects.find((proj) => {
    if (proj.id.toLowerCase() === target || proj.name.toLowerCase() === target) {
      return true;
    }
    const slug = proj.repoUrl.replace(/\/+$/, '').split('/').pop()?.toLowerCase();
    return slug === target;
  });
}
