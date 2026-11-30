import React from 'react';
import { Box, Text } from 'ink';
import { formatRelativeTime } from '../../time.js';
import type { GitHubStatsSnapshot, RemoteDataSource, Theme } from '../../types.js';
import { fitText } from './layout.js';

interface StatusLineProps {
  stats: GitHubStatsSnapshot | null;
  statsStatus: 'loading' | 'ready' | 'unavailable';
  statsSource?: RemoteDataSource;
  theme: Theme;
  maxWidth: number;
  compactMode: boolean;
  cursorInfo?: string;
}

export const StatusLine: React.FC<StatusLineProps> = ({
  stats,
  statsStatus,
  statsSource,
  theme,
  maxWidth,
  compactMode,
  cursorInfo,
}) => {
  if (!stats) {
    const hintMsg =
      statsStatus === 'loading'
        ? compactMode
          ? '[g/l/c/m] Links'
          : '[g/l/c/m] Open Links  •  [r] Refresh'
        : compactMode
          ? '[r] Retry  •  [o] GitHub'
          : '[r] Retry snapshot  •  [o] Open GitHub';
    return (
      <Box flexShrink={0}>
        <Text color={theme.muted} wrap="truncate-end">
          {fitText(hintMsg, maxWidth, false)}
        </Text>
      </Box>
    );
  }

  const age = formatRelativeTime(stats.updatedAt, Date.now(), compactMode);
  const sourceTag = statsSource ? `source: ${statsSource}` : 'snapshot';

  const statsSummary = compactMode
    ? `repos ${stats.publicRepos} · fol ${stats.followers} · ${statsSource ?? 'cache'} · ${age}`
    : `${sourceTag} · updated ${age}`;

  const text = cursorInfo
    ? compactMode
      ? `${cursorInfo} │ ${statsSource ?? 'cache'} · ${age}`
      : `${cursorInfo} │ ${statsSummary}`
    : statsSummary;

  return (
    <Box flexShrink={0}>
      <Text color={cursorInfo ? theme.accent : theme.muted} wrap="truncate-end">
        {fitText(text, maxWidth, false)}
      </Text>
    </Box>
  );
};
