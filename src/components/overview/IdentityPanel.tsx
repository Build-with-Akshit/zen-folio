import React from 'react';
import { Box, Text } from 'ink';
import { sanitizeText } from '../../remote.js';
import { splitGraphemes } from '../../textWrap.js';
import { formatGitHubUptime } from '../../time.js';
import type { ProfileData, Theme } from '../../types.js';
import type { VisitorInfo } from '../../visitor.js';
import type { RemoteSyncStatus } from '../BootScreen.js';
import { fitText } from './layout.js';

export const AKSHIT_ASCII = [
  ' █████╗ ██╗  ██╗███████╗██╗  ██╗██╗████████╗',
  '██╔══██╗██║ ██╔╝██╔════╝██║  ██║██║╚══██╔══╝',
  '███████║█████╔╝ ███████╗███████║██║   ██║',
  '██╔══██║██╔═██╗ ╚════██║██╔══██║██║   ██║',
  '██║  ██║██║  ██╗███████║██║  ██║██║   ██║',
  '╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝   ╚═╝',
];

interface IdentityPanelProps {
  profile: ProfileData;
  theme: Theme;
  visitor: VisitorInfo;
  showBanner: boolean;
  showVisitor: boolean;
  compactMode: boolean;
  mediumMode: boolean;
  columnWidth: number;
  remoteStatus: RemoteSyncStatus;
  createdAt?: string;
  nowMs: number;
  visibleTitleChars?: number;
  specsExpanded?: boolean;
  actionNote?: string;
}

export const IdentityPanel: React.FC<IdentityPanelProps> = ({
  profile,
  theme,
  visitor,
  showBanner,
  showVisitor,
  compactMode,
  mediumMode,
  columnWidth,
  remoteStatus,
  createdAt,
  nowMs,
  visibleTitleChars,
  specsExpanded = false,
  actionNote = '',
}) => {
  const uptimeText = formatGitHubUptime(createdAt, nowMs, !compactMode);

  const getSpec = (keyName: string): string => {
    const found = profile.specs.find(
      ([k]) => sanitizeText(k).toLowerCase() === keyName.toLowerCase()
    );
    return found ? sanitizeText(found[1]) : '';
  };

  const fullTitle = getSpec('Title') || sanitizeText(profile.role);
  const titleGraphemes = splitGraphemes(fullTitle);
  const displayedTitle =
    visibleTitleChars !== undefined && visibleTitleChars < titleGraphemes.length
      ? titleGraphemes.slice(0, visibleTitleChars).join('')
      : fullTitle;

  const college = getSpec('College') || sanitizeText(profile.college);
  const focus = getSpec('Focus');
  const location = getSpec('Location');

  const shortBadge =
    remoteStatus === 'raw' || remoteStatus === 'mirror'
      ? `[data: ${remoteStatus}]`
      : '[data: bundled]';

  // Compact 80x22 layout (3 rows max): bold AKSHIT header, full title, hotkey launchers.
  if (compactMode || !showBanner) {
    const headerLeft = uptimeText
      ? `${profile.name.toUpperCase()} · MSIT · ${uptimeText}`
      : `${profile.name.toUpperCase()} · ${college}`;
    const expandTag = specsExpanded ? '▲ [i]' : '▼ [i]';

    return (
      <Box flexDirection="column" flexGrow={1}>
        <Box justifyContent="space-between" gap={1}>
          <Text color={theme.primary} bold wrap="truncate-end">
            {fitText(headerLeft, Math.max(18, columnWidth - shortBadge.length - 1), false)}
          </Text>
          <Text color={theme.muted}>{shortBadge}</Text>
        </Box>
        <Text color={theme.text} bold wrap="truncate-end">
          {fitText(displayedTitle, columnWidth, false)}
        </Text>
        {specsExpanded ? (
          <Box justifyContent="space-between" gap={1}>
            <Text color={theme.secondary} wrap="truncate-end">
              {fitText(`${focus} · ${location}`, Math.max(16, columnWidth - expandTag.length - 1), false)}
            </Text>
            <Text color={theme.accent}>{expandTag}</Text>
          </Box>
        ) : (
          <Box justifyContent="space-between" gap={1}>
            <Text wrap="truncate-end">
              <Text color={theme.accent} bold>[g]</Text>
              <Text color={theme.text}> GitHub </Text>
              <Text color={theme.accent} bold>[l]</Text>
              <Text color={theme.text}> LinkedIn </Text>
              <Text color={theme.accent} bold>[c]</Text>
              <Text color={theme.text}> LC </Text>
              <Text color={theme.accent} bold>[m]</Text>
              <Text color={theme.text}> Mail</Text>
            </Text>
            <Text color={theme.accent}>{expandTag}</Text>
          </Box>
        )}
      </Box>
    );
  }

  const logoWidth = 44;
  const rightGap = 2;
  const rightWidth = Math.max(22, columnWidth - logoWidth - rightGap);

  // Medium 100x30 layout: 6-row Hero block left + compact stack right, full Title + Focus below.
  if (mediumMode) {
    const visitorLine = showVisitor ? `${visitor.os} · ${visitor.terminal}` : '';
    const taglineCombined = focus ? `${displayedTitle} · ${focus}` : displayedTitle;

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={rightGap}>
          <Box width={logoWidth} flexShrink={0} flexDirection="column">
            {AKSHIT_ASCII.map((line, idx) => (
              <Text key={idx} color={theme.primary} bold>
                {line}
              </Text>
            ))}
          </Box>
          <Box flexGrow={1} width={rightWidth} flexDirection="column">
            <Text color={theme.secondary} bold wrap="truncate-end">
              {fitText(college, rightWidth, false)}
            </Text>
            <Text color={theme.muted} wrap="truncate-end">
              {fitText(location, rightWidth, false)}
            </Text>
            <Text color={theme.success} bold wrap="truncate-end">
              {uptimeText ? fitText(`up ${uptimeText}`, rightWidth, false) : ''}
            </Text>
            <Text wrap="truncate-end">
              <Text color={theme.accent} bold>[g]</Text>
              <Text color={theme.text}> GitHub  </Text>
              <Text color={theme.accent} bold>[l]</Text>
              <Text color={theme.text}> LinkedIn</Text>
            </Text>
            <Text wrap="truncate-end">
              <Text color={theme.accent} bold>[c]</Text>
              <Text color={theme.text}> LeetCode </Text>
              <Text color={theme.accent} bold>[m]</Text>
              <Text color={theme.text}> Email</Text>
            </Text>
            <Text color={actionNote ? theme.success : theme.muted} wrap="truncate-end">
              {fitText(actionNote || visitorLine, rightWidth, false)}
            </Text>
          </Box>
        </Box>
        <Text color={theme.text} bold wrap="truncate-end">
          {fitText(taglineCombined, columnWidth, false)}
        </Text>
      </Box>
    );
  }

  // Full Hero (128x34 & 148x35+): giant 6-row AKSHIT block + balanced 6-row identity/hotkey stack.
  const eduFocusLine = focus ? `${college} · ${focus}` : college;
  const metaLine = uptimeText
    ? `${location} · GitHub uptime ${uptimeText}`
    : location;
  const visitorLine = showVisitor
    ? columnWidth >= 110
      ? `visitor │ ${visitor.os} · ${visitor.terminal} · Node ${visitor.node} · ${visitor.theme}`
      : `visitor: ${visitor.os} · ${visitor.terminal} · ${visitor.node} · ${visitor.theme}`
    : '';

  return (
    <Box flexDirection="row" gap={rightGap}>
      <Box width={logoWidth} flexShrink={0} flexDirection="column">
        {AKSHIT_ASCII.map((line, idx) => (
          <Text key={idx} color={theme.primary} bold>
            {line}
          </Text>
        ))}
      </Box>

      <Box flexGrow={1} width={rightWidth} flexDirection="column">
        <Text color={theme.text} bold wrap="truncate-end">
          {fitText(displayedTitle, rightWidth, false)}
        </Text>
        <Text color={theme.secondary} wrap="truncate-end">
          {fitText(eduFocusLine, rightWidth, false)}
        </Text>
        <Text color={uptimeText ? theme.success : theme.muted} bold={Boolean(uptimeText)} wrap="truncate-end">
          {fitText(metaLine, rightWidth, false)}
        </Text>
        <Text wrap="truncate-end">
          <Text color={theme.accent} bold>[g]</Text>
          <Text color={theme.primary}> GitHub  </Text>
          <Text color={theme.accent} bold>[l]</Text>
          <Text color={theme.primary}> LinkedIn  </Text>
          <Text color={theme.accent} bold>[c]</Text>
          <Text color={theme.primary}> LeetCode  </Text>
          <Text color={theme.accent} bold>[m]</Text>
          <Text color={theme.primary}> Email</Text>
        </Text>
        <Text color={theme.muted} wrap="truncate-end">
          {fitText(visitorLine, rightWidth, false)}
        </Text>
        <Text color={actionNote ? theme.success : theme.muted} wrap="truncate-end">
          {actionNote
            ? fitText(`✓ ${actionNote}`, rightWidth, false)
            : ''}
        </Text>
      </Box>
    </Box>
  );
};
