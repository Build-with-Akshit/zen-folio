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
  if (statsStatus === 'loading' && !stats) {
    return (
      <Box flexShrink={0}>
        <Text color={theme.accent} wrap="truncate-end">
          Loading GitHub telemetry snapshot...
        </Text>
      </Box>
    );
  }

  if (!stats) {
    const offlineMsg = compactMode
      ? 'GitHub unavailable · [r] Retry  [o] Open'
      : 'GitHub stats unavailable · [r] Retry snapshot · [o] Open GitHub';
    return (
      <Box flexShrink={0}>
        <Text color={theme.muted} wrap="truncate-end">
          {fitText(offlineMsg, maxWidth, false)}
        </Text>
      </Box>
    );
  }

  const age = formatRelativeTime(stats.updatedAt, Date.now(), compactMode);
  const sourceTag = statsSource ? `source: ${statsSource}` : 'snapshot';

  const statsSummary = compactMode
    ? `repos ${stats.publicRepos} · fol ${stats.followers} · ${statsSource ?? 'cache'} · ${age}`
    : `repos ${stats.publicRepos} · followers ${stats.followers} · following ${stats.following} · ${sourceTag} · updated ${age}`;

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
