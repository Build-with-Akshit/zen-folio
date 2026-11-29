import React from 'react';
import { Box, Text } from 'ink';
import type { RemoteSyncStatus } from './BootScreen.js';
import type { ProfileData, Theme } from '../types.js';

export const AKSHIT_ASCII = [
  '    ___    __ __ _____ __  ____________',
  '   /   |  / //_// ___// / / /  _/_  __/',
  '  / /| | / ,<   \\__ \\/ /_/ // /  / /   ',
  ' / ___ |/ /| | ___/ / __  // /  / /    ',
  '/_/  |_/_/ |_|/____/_/ /_/___/ /_/     ',
];

interface HomeViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  remoteStatus: RemoteSyncStatus;
}

function formatDateTag(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return ` • ${d.toISOString().slice(0, 10)}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  remoteStatus,
}) => {
  const sideBySide = viewportWidth >= 76 && viewportHeight >= 14;
  const compactHeight = viewportHeight < 20;

  const visibleSpecs = compactHeight && !sideBySide
    ? profile.specs.slice(0, 4)
    : profile.specs;

  const dateTag = formatDateTag(profile.updatedAt);
  const syncBadge =
    remoteStatus === 'raw' || remoteStatus === 'mirror'
      ? `[data: ${remoteStatus}${dateTag}]`
      : '[data: bundled]';

  if (sideBySide) {
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={2}>
          <Box width={40} flexShrink={0} flexDirection="column">
            {AKSHIT_ASCII.map((line, idx) => (
              <Text key={idx} color={theme.primary} bold>
                {line}
              </Text>
            ))}
            <Box marginTop={1} gap={2}>
              <Text color={theme.muted}>{syncBadge}</Text>
            </Box>
          </Box>

          <Box flexGrow={1} flexDirection="column">
            <Text color={theme.secondary} bold>
              {profile.handle}@zen-folio
            </Text>
            <Text color={theme.muted}>{'─'.repeat(28)}</Text>
            {visibleSpecs.map(([key, val]) => (
              <Box key={key}>
                <Box width={11} flexShrink={0}>
                  <Text color={theme.accent} bold>
                    {key}:
                  </Text>
                </Box>
                <Text color={theme.text} wrap="truncate-end">
                  {val}
                </Text>
              </Box>
            ))}
          </Box>
        </Box>

        <Box
          borderStyle="round"
          borderColor={theme.muted}
          paddingX={1}
          flexDirection="column"
        >
          <Text color={theme.success}>{profile.status}</Text>
          <Text color={theme.muted} wrap="truncate-end">
            Use [1-6] or [←/→] to explore • [t] Theme • [/] Mini-Shell
          </Text>
        </Box>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Box flexDirection="column">
        {AKSHIT_ASCII.map((line, idx) => (
          <Text key={idx} color={theme.primary} bold>
            {line}
          </Text>
        ))}
      </Box>

      <Box justifyContent="space-between" marginTop={compactHeight ? 0 : 1}>
        <Text color={theme.secondary} bold>
          {profile.handle}@zen-folio
        </Text>
        <Text color={theme.muted}>{syncBadge}</Text>
      </Box>

      {!compactHeight && <Text color={theme.muted}>{'─'.repeat(28)}</Text>}

      {visibleSpecs.map(([key, val]) => (
        <Box key={key}>
          <Box width={11} flexShrink={0}>
            <Text color={theme.accent} bold>
              {key}:
            </Text>
          </Box>
          <Text color={theme.text} wrap="truncate-end">
            {val}
          </Text>
        </Box>
      ))}

      {compactHeight ? (
        <Text color={theme.success} wrap="truncate-end">
          {profile.status}
        </Text>
      ) : (
        <Box
          marginTop={1}
          borderStyle="round"
          borderColor={theme.muted}
          paddingX={1}
          flexDirection="column"
        >
          <Text color={theme.success}>{profile.status}</Text>
          <Text color={theme.muted} wrap="truncate-end">
            Use [1-6] or [←/→] to explore • [t] Theme • [/] Mini-Shell
          </Text>
        </Box>
      )}
    </Box>
  );
};
