import React, { useMemo } from 'react';
import { Box, Text } from 'ink';
import { formatCalendarDayLabel, getMonthShortName } from '../../time.js';
import type { GitHubCalendar, GitHubCalendarWeek, Theme } from '../../types.js';
import { fitText } from './layout.js';

export const HEATMAP_CHARS = [' ', '░', '▒', '▓', '█'] as const;
const DAY_INDEX_LABELS: Record<number, 'Mon' | 'Wed' | 'Fri'> = {
  1: 'Mon',
  3: 'Wed',
  5: 'Fri',
};

export interface HeatmapQuartiles {
  q1: number;
  q2: number;
  q3: number;
}

export function computeQuartiles(weeks: GitHubCalendarWeek[]): HeatmapQuartiles {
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

export function getHeatLevel(count: number, quartiles: HeatmapQuartiles): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count <= quartiles.q1) return 1;
  if (count <= quartiles.q2) return 2;
  if (count <= quartiles.q3) return 3;
  return 4;
}

export function buildMonthHeaderRow(weeks: GitHubCalendarWeek[], indentCols: number): string {
  const cols = new Array(weeks.length).fill(' ');
  let lastLabelEnd = -2;

  for (let i = 0; i < weeks.length; i++) {
    const mon = getMonthShortName(weeks[i]!.firstDay);
    if (!mon) continue;
    const prevMon = i > 0 ? getMonthShortName(weeks[i - 1]!.firstDay) : '';
    if ((i === 0 || mon !== prevMon) && i >= lastLabelEnd + 1) {
      for (let c = 0; c < mon.length && i + c < weeks.length; c++) {
        cols[i + c] = mon[c]!;
      }
      lastLabelEnd = i + mon.length;
    }
  }

  return ' '.repeat(indentCols) + cols.join('');
}

interface HeatmapProps {
  calendar?: GitHubCalendar;
  theme: Theme;
  maxWeeks: number;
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
  theme,
  maxWeeks,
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

  const quartiles = useMemo(
    () => computeQuartiles(calendar?.weeks ?? []),
    [calendar]
  );

  const labelSet = useMemo(() => new Set<string>(shownDayLabels), [shownDayLabels]);

  if (!calendar || visibleWeeks.length === 0) {
    return (
      <Box width={boxWidth} flexShrink={0} flexDirection="column">
        <Text color={theme.secondary} bold wrap="truncate-end">
          CONTRIBUTIONS
        </Text>
        <Text color={theme.muted} wrap="truncate-end">
          Contribution data unavailable
        </Text>
      </Box>
    );
  }

  const totalWeeksCount = calendar.weeks.length;
  const shownCount = visibleWeeks.length;
  const headerLabel =
    shownCount < totalWeeksCount
      ? `CONTRIBUTIONS · ${shownCount}/${totalWeeksCount}w · ${calendar.totalContributions}/yr`
      : `CONTRIBUTIONS · ${shownCount}w · ${calendar.totalContributions} total`;
  const compactHeader =
    boxWidth >= 24
      ? `CONTRIB · ${shownCount}w · ${calendar.totalContributions}/yr`
      : `CONTRIB · ${shownCount}w · ${calendar.totalContributions}`;

  const monthRow = showMonths ? buildMonthHeaderRow(visibleWeeks, 4) : '';
  const safeWeekIdx = Math.max(0, Math.min(cursorWeekIdx, visibleWeeks.length - 1));
  const safeDayIdx = Math.max(0, Math.min(cursorDayIdx, 6));
  const activeWeek = visibleWeeks[safeWeekIdx]!;
  const activeCount = activeWeek.days[safeDayIdx] ?? 0;
  const activeDateLabel = formatCalendarDayLabel(activeWeek.firstDay, safeDayIdx);
  const cursorSummary = `${activeDateLabel} · ${activeCount}`;
  const revealed = revealedWeeks ?? visibleWeeks.length;

  return (
    <Box width={boxWidth} flexShrink={0} flexDirection="column">
      <Text color={isFocused ? theme.primary : theme.secondary} bold wrap="truncate-end">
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
              const isCursor = isFocused && wIdx === safeWeekIdx && dayIdx === safeDayIdx;

              if (isCursor) {
                return (
                  <Text
                    key={`c-${wIdx}-${dayIdx}`}
                    backgroundColor={theme.accent}
                    color="black"
                    bold
                  >
                    {ch === ' ' ? '·' : ch}
                  </Text>
                );
              }

              return (
                <Text
                  key={`c-${wIdx}-${dayIdx}`}
                  color={lvl === 0 ? theme.muted : theme.success}
                >
                  {ch}
                </Text>
              );
            })}
          </Text>
        );
      })}

      {showMonths && (
        <Box justifyContent="space-between" width={boxWidth}>
          <Text color={theme.muted} wrap="truncate-end">
            {'  0 '}
            <Text color={theme.success}>░▒▓█</Text>
            {boxWidth >= 34 ? ' activity' : ''}
          </Text>
          <Text color={isFocused ? theme.accent : theme.muted}>
            {statusNote ?? cursorSummary}
          </Text>
        </Box>
      )}
    </Box>
  );
};
