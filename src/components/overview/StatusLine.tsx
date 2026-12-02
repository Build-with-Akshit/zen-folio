import React from 'react';
import { Box, Text } from 'ink';
import { formatRelativeTime } from '../../time.js';
import type { GitHubStatsSnapshot, RemoteDataSource, Theme } from '../../types.js';
import { fitText } from './layout.js';

interface StatusLineProps {
  stats: GitHubStatsSnapshot | null;
  statsStatus: 'loading' | 'ready' | 'unavailable';
  statsSource?: RemoteDataSource;
  statsIsSnapshot?: boolean;
  theme: Theme;
  maxWidth: number;
  compactMode: boolean;
  cursorInfo?: string;
}

export const StatusLine: React.FC<StatusLineProps> = ({
  stats,
  statsStatus,
  statsSource,
  statsIsSnapshot = false,
  theme,
  maxWidth,
  compactMode,
  cursorInfo,
}) => {
  if (!stats) {
    const hintMsg =
      statsStatus === 'loading'
        ? compactMode
          ? 'Syncing GitHub · [g/l/c/m]'
          : 'Syncing GitHub stats · [g/l/c/m] Links  •  [r] Refresh'
        : compactMode
          ? '[r] Retry  •  [o] GitHub'
          : '[o] Open GitHub  •  [3] Projects  •  [r] Retry';
    return (
      <Box flexShrink={0}>
        <Text color={theme.muted} wrap="truncate-end">
          {fitText(hintMsg, maxWidth, false)}
        </Text>
      </Box>
    );
  }

  const snapshotDate = new Date(stats.updatedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const age = formatRelativeTime(stats.updatedAt, Date.now(), compactMode);
  const sourceTag = statsIsSnapshot
    ? `offline · snapshot ${snapshotDate} · [r] retry`
    : statsSource
      ? `source: ${statsSource} · updated ${age}`
      : `snapshot · updated ${age}`;

  const statsSummary = compactMode
    ? statsIsSnapshot
      ? `offline · snapshot ${snapshotDate} · [r] retry`
      : `repos ${stats.publicRepos} · fol ${stats.followers} · ${statsSource ?? 'cache'} · ${age}`
    : sourceTag;

  const text = cursorInfo
    ? compactMode
      ? statsIsSnapshot
        ? `${cursorInfo} │ snapshot ${snapshotDate}`
        : `${cursorInfo} │ ${statsSource ?? 'cache'} · ${age}`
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
