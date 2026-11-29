import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import type { ProfileData, Theme } from '../types.js';

interface AchievementsViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportHeight: number;
  isActive: boolean;
}

export const AchievementsView: React.FC<AchievementsViewProps> = ({
  profile,
  theme,
  viewportHeight,
  isActive,
}) => {
  const [scrollOffset, setScrollOffset] = useState(0);

  const items = profile.achievements;
  const availableRows = Math.max(4, viewportHeight - 2);
  const needsScroll = items.length > availableRows;
  const maxOffset = Math.max(0, items.length - availableRows);
  const safeOffset = Math.min(scrollOffset, maxOffset);
  const spacious = viewportHeight >= items.length + 5;

  useInput(
    (input, key) => {
      if (!needsScroll) return;
      if (key.downArrow || input === 'j') {
        setScrollOffset((prev) => Math.min(maxOffset, prev + 1));
      } else if (key.upArrow || input === 'k') {
        setScrollOffset((prev) => Math.max(0, prev - 1));
      }
    },
    { isActive: isActive && needsScroll }
  );

  const visibleItems = needsScroll
    ? items.slice(safeOffset, safeOffset + availableRows)
    : items;

  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between">
        <Text color={theme.primary} bold>
          ACHIEVEMENTS &amp; CERTIFICATIONS
        </Text>
        {needsScroll && (
          <Text color={theme.muted}>
            [↑/↓ or j/k] {safeOffset + 1}-{Math.min(items.length, safeOffset + availableRows)}/
            {items.length}
          </Text>
        )}
      </Box>

      <Box flexDirection="column" marginTop={spacious ? 1 : 0} gap={spacious ? 0 : 0}>
        {visibleItems.map((item, idx) => {
          const dateLabel = (item.date || '—').padEnd(11);
          return (
            <Box key={`${item.title}-${idx}`} flexDirection="column">
              <Text wrap="truncate-end">
                <Text color={item.date ? theme.accent : theme.muted} bold>
                  [{dateLabel}]
                </Text>
                <Text color={theme.text}> {item.title}</Text>
              </Text>
              {item.detail && spacious && (
                <Text color={theme.muted} wrap="truncate-end">
                  {'              '}│ {item.detail}
                </Text>
              )}
            </Box>
          );
        })}
      </Box>

      {!needsScroll && (
        <Box marginTop={spacious ? 1 : 0}>
          <Text color={theme.muted} wrap="truncate-end">
            {items.length} verified records • [—] where date unrecorded
          </Text>
        </Box>
      )}
    </Box>
  );
};
