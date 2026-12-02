import React, { useMemo } from 'react';
import { Box, Text } from 'ink';
import { formatCalendarDayLabel, getMonthShortName } from '../../time.js';
import type { GitHubCalendar, GitHubCalendarWeek, Theme } from '../../types.js';
import { fitText } from './layout.js';

// High-contrast 5-tier glyphs: visible dot '·' on 0-commit days, stepped solid blocks for activity.
const HEATMAP_CHARS = ['·', '░', '▒', '▓', '█'] as const;
const DAY_INDEX_LABELS: Record<number, 'Mon' | 'Wed' | 'Fri'> = {
  1: 'Mon',
  3: 'Wed',
  5: 'Fri',
};

interface HeatmapQuartiles {
  q1: number;
  q2: number;
  q3: number;
}

function computeQuartiles(weeks: GitHubCalendarWeek[]): HeatmapQuartiles {
  const nonZero: number[] = [];
  for (const w of weeks) {
    for (const c of w.days) {
      if (c > 0) nonZero.push(c);
    }
  }
  if (nonZero.length === 0) return { q1: 1, q2: 2, q3: 3 };
  nonZero.sort((a, b) => a - b);
  return {
    q1: nonZero[Math.floor((nonZero.length - 1) * 0.25)] ?? 1,
    q2: nonZero[Math.floor((nonZero.length - 1) * 0.5)] ?? 2,
    q3: nonZero[Math.floor((nonZero.length - 1) * 0.75)] ?? 3,
  };
}

function getHeatLevel(count: number, quartiles: HeatmapQuartiles): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count <= quartiles.q1) return 1;
  if (count <= quartiles.q2) return 2;
  if (count <= quartiles.q3) return 3;
  return 4;
}

function buildMonthHeaderRow(
  weeks: GitHubCalendarWeek[],
  indentCols: number,
  cellWidth = 1
): string {
  const totalCols = weeks.length * cellWidth;
  const cols = new Array(totalCols).fill(' ');
  let lastLabelEnd = -2;

  for (let i = 0; i < weeks.length; i++) {
    const mon = getMonthShortName(weeks[i]!.firstDay);
    if (!mon) continue;
    const prevMon = i > 0 ? getMonthShortName(weeks[i - 1]!.firstDay) : '';
    const colStart = i * cellWidth;
    if ((i === 0 || mon !== prevMon) && colStart >= lastLabelEnd + 1) {
      for (let c = 0; c < mon.length && colStart + c < totalCols; c++) {
        cols[colStart + c] = mon[c]!;
      }
      lastLabelEnd = colStart + mon.length;
    }
  }

  return ' '.repeat(indentCols) + cols.join('');
}

function getHeatStyle(
  lvl: 0 | 1 | 2 | 3 | 4,
  theme: Theme
): { color: string; bold: boolean } {
  if (theme.id === 'breach') {
    switch (lvl) {
      case 0:
        return { color: theme.muted, bold: false };
      case 1:
        return { color: '#991B1B', bold: false };
      case 2:
        return { color: '#DC2626', bold: false };
      case 3:
        return { color: '#FF3B4E', bold: true };
      case 4:
        return { color: '#F59E0B', bold: true };
    }
  }

  switch (lvl) {
    case 0:
      return { color: theme.muted, bold: false };
    case 1:
      return { color: theme.success, bold: false };
    case 2:
      return { color: theme.secondary, bold: false };
    case 3:
      return { color: theme.secondary, bold: true };
    case 4:
      return { color: theme.primary, bold: true };
  }
}

interface HeatmapProps {
  calendar?: GitHubCalendar;
  isLoading?: boolean;
  theme: Theme;
  maxWeeks: number;
  spacedCells: boolean;
  shownDayLabels: readonly ('Mon' | 'Wed' | 'Fri')[];
  showMonths: boolean;
  boxWidth: number;
  cursorWeekIdx: number;
  cursorDayIdx: number;
  isFocused: boolean;
  revealedWeeks?: number;
  statusNote?: string;
}

export const Heatmap: React.FC<HeatmapProps> = ({
  calendar,
  isLoading = false,
  theme,
  maxWeeks,
  spacedCells,
  shownDayLabels,
  showMonths,
  boxWidth,
  cursorWeekIdx,
  cursorDayIdx,
  isFocused,
  revealedWeeks,
  statusNote,
}) => {
  const visibleWeeks = useMemo(() => {
    if (!calendar || calendar.weeks.length === 0) return [];
    return calendar.weeks.slice(-maxWeeks);
  }, [calendar, maxWeeks]);

  const quartiles = useMemo(() => computeQuartiles(calendar?.weeks ?? []), [calendar]);
  const labelSet = useMemo(() => new Set<string>(shownDayLabels), [shownDayLabels]);

  if (!calendar || visibleWeeks.length === 0) {
    if (!isLoading) {
      return (
        <Box width={boxWidth} flexShrink={0} flexDirection="column">
          <Text color={theme.secondary} bold wrap="truncate-end">
            ACTIVITY GRAPH
          </Text>
          <Text color={theme.muted} wrap="truncate-end">
            Contribution data unavailable
          </Text>
        </Box>
      );
    }

    const cellWidth = spacedCells ? 2 : 1;
    const skeletonCols = Math.max(6, Math.min(maxWeeks, Math.floor((boxWidth - 4) / cellWidth)));
    const dotRow = (spacedCells ? '· ' : '·').repeat(skeletonCols);

    return (
      <Box width={boxWidth} flexShrink={0} flexDirection="column">
        <Text color={theme.secondary} bold wrap="truncate-end">
          {fitText(boxWidth >= 34 ? 'CONTRIBUTIONS · syncing...' : 'CONTRIB · syncing...', boxWidth, false)}
        </Text>
        {showMonths && (
          <Text color={theme.muted} wrap="truncate-end">
            {' '.repeat(4)}
          </Text>
        )}
        {[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
          const dayName = DAY_INDEX_LABELS[dayIdx];
          const prefix = dayName && labelSet.has(dayName) ? `${dayName} ` : '    ';
          return (
            <Text key={`skel-${dayIdx}`} color={theme.muted} wrap="truncate-end">
              {fitText(prefix + dotRow, boxWidth, false)}
            </Text>
          );
        })}
        {showMonths && (
          <Text color={theme.muted} wrap="truncate-end">
            {fitText('· 0 ░░░░ syncing live telemetry', boxWidth, false)}
          </Text>
        )}
      </Box>
    );
  }

  const totalWeeksCount = calendar.weeks.length;
  const shownCount = visibleWeeks.length;
  const headerLabel =
    shownCount < totalWeeksCount
      ? `CONTRIBUTIONS · ${shownCount}w / ${totalWeeksCount}w`
      : `CONTRIBUTIONS · ${shownCount}w`;
  const compactHeader =
    boxWidth >= 24
      ? `CONTRIB · ${shownCount}w`
      : `CONTRIB ${shownCount}w · ${calendar.totalContributions}`;

  const cellWidth = spacedCells ? 2 : 1;
  const monthRow = showMonths ? buildMonthHeaderRow(visibleWeeks, 4, cellWidth) : '';
  const safeWeekIdx = Math.max(0, Math.min(cursorWeekIdx, visibleWeeks.length - 1));
  const safeDayIdx = Math.max(0, Math.min(cursorDayIdx, 6));
  const activeWeek = visibleWeeks[safeWeekIdx]!;
  const activeCount = activeWeek.days[safeDayIdx] ?? 0;
  const activeDateLabel = formatCalendarDayLabel(activeWeek.firstDay, safeDayIdx);
  const cursorSummary = `${activeDateLabel} · ${activeCount}`;
  const revealed = revealedWeeks ?? visibleWeeks.length;

  return (
    <Box width={boxWidth} flexShrink={0} flexDirection="column">
      <Text color={isFocused ? 'blueBright' : theme.secondary} bold wrap="truncate-end">
        {fitText(boxWidth >= 34 ? headerLabel : compactHeader, boxWidth, false)}
      </Text>

      {showMonths && (
        <Text color={theme.muted} wrap="truncate-end">
          {fitText(monthRow, boxWidth, false)}
        </Text>
      )}

      {[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
        const dayName = DAY_INDEX_LABELS[dayIdx];
        const prefix = dayName && labelSet.has(dayName) ? `${dayName} ` : '    ';

        return (
          <Text key={`day-${dayIdx}`} wrap="truncate-end">
            <Text color={theme.muted}>{prefix}</Text>
            {visibleWeeks.map((week, wIdx) => {
              const isVisible = wIdx < revealed;
              const count = isVisible ? (week.days[dayIdx] ?? 0) : 0;
              const lvl = getHeatLevel(count, quartiles);
              const ch = HEATMAP_CHARS[lvl];
              const style = getHeatStyle(lvl, theme);
              const isCursor = isFocused && wIdx === safeWeekIdx && dayIdx === safeDayIdx;
              const trailing = spacedCells ? ' ' : '';

              if (isCursor) {
                const cursorBg = theme.id === 'breach' ? 'cyanBright' : 'magentaBright';
                const cursorFg = theme.id === 'breach' ? 'black' : 'white';
                const cursorGlyph = lvl === 0 ? '·' : '◆';
                return (
                  <React.Fragment key={`c-${wIdx}-${dayIdx}`}>
                    <Text backgroundColor={cursorBg} color={cursorFg} bold>
                      {cursorGlyph}
                    </Text>
                    {trailing && <Text>{trailing}</Text>}
                  </React.Fragment>
                );
              }

              return (
                <Text
                  key={`c-${wIdx}-${dayIdx}`}
                  color={style.color}
                  bold={style.bold}
                >
                  {ch + trailing}
                </Text>
              );
            })}
          </Text>
        );
      })}

      {showMonths && (
        <Box justifyContent="space-between" width={Math.min(boxWidth, 4 + visibleWeeks.length * cellWidth)}>
          <Text wrap="truncate-end">
            <Text color={theme.muted}>· 0 </Text>
            <Text color={getHeatStyle(1, theme).color} bold={getHeatStyle(1, theme).bold}>░</Text>
            <Text color={getHeatStyle(2, theme).color} bold={getHeatStyle(2, theme).bold}>▒</Text>
            <Text color={getHeatStyle(3, theme).color} bold={getHeatStyle(3, theme).bold}>▓</Text>
            <Text color={getHeatStyle(4, theme).color} bold={getHeatStyle(4, theme).bold}>█</Text>
            {boxWidth >= 34 && <Text color={theme.muted}> max</Text>}
          </Text>
          <Text color={isFocused ? theme.accent : theme.muted} bold={isFocused}>
            {statusNote ?? cursorSummary}
          </Text>
        </Box>
      )}
    </Box>
  );
};
