import React from 'react';
import { Box, Text } from 'ink';
import { sanitizeText } from '../../remote.js';
import { splitGraphemes, wrapTextLines } from '../../textWrap.js';
import { formatGitHubUptime } from '../../time.js';
import type { ProfileData, Theme } from '../../types.js';
import type { RemoteSyncStatus } from '../BootScreen.js';
import { fitText } from './layout.js';

export const AKSHIT_ASCII = [
  '    ___    __ __ _____ __  ____________',
  '   /   |  / //_// ___// / / /  _/_  __/',
  '  / /| | / ,<   \\__ \\/ /_/ // /  / /',
  ' / ___ |/ /| | ___/ / __  // /  / /',
  '/_/  |_/_/ |_|/____/_/ /_/___/ /_/',
];

export function formatSpecValue(key: string, value: string): string {
  const cleanKey = sanitizeText(key).toLowerCase();
  const cleanVal = sanitizeText(value);
  // Bug 3 fix: Devanagari in linkedin.com/in/हृद्य-रवींदे causes Ink width miscalculation.
  if (cleanKey === 'linkedin' || cleanVal.includes('linkedin.com/in/')) {
    return 'linkedin.com/in/…';
  }
  return cleanVal;
}

interface IdentityPanelProps {
  profile: ProfileData;
  theme: Theme;
  showBanner: boolean;
  compactMode: boolean;
  mediumMode?: boolean;
  columnWidth: number;
  remoteStatus: RemoteSyncStatus;
  createdAt?: string;
  nowMs: number;
  visibleTitleChars?: number;
  specsExpanded?: boolean;
}

export const IdentityPanel: React.FC<IdentityPanelProps> = ({
  profile,
  theme,
  showBanner,
  compactMode,
  mediumMode = false,
  columnWidth,
  remoteStatus,
  createdAt,
  nowMs,
  visibleTitleChars,
  specsExpanded = false,
}) => {
  const uptimeText = formatGitHubUptime(createdAt, nowMs, !compactMode);

  const getSpec = (keyName: string): string => {
    const found = profile.specs.find(
      ([k]) => sanitizeText(k).toLowerCase() === keyName.toLowerCase()
    );
    return found ? formatSpecValue(found[0], found[1]) : '';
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
  const github = getSpec('GitHub');
  const leetcode = getSpec('LeetCode');
  const email = getSpec('Email');
  const linkedin = getSpec('LinkedIn');

  // Compact 80x22 mode: 3 rows total inside Zone A.
  if (compactMode || !showBanner) {
    const headerLeft = uptimeText
      ? `${profile.handle}@zen-folio · up ${uptimeText}`
      : `${profile.handle}@zen-folio`;
    const shortBadge =
      remoteStatus === 'raw' || remoteStatus === 'mirror'
        ? `[data: ${remoteStatus}]`
        : '[data: bundled]';

    const compactLine1 = `Title: ${displayedTitle}`;
    const compactLine2 = specsExpanded
      ? `Focus: ${focus}`
      : `LinkedIn: ${linkedin || 'linkedin.com/in/…'} · MSIT`;
    const moreTag = specsExpanded ? '▲ less' : '▼ more [i]';

    return (
      <Box flexDirection="column" flexGrow={1}>
        <Box justifyContent="space-between" gap={1}>
          <Text color={theme.secondary} bold wrap="truncate-end">
            {fitText(headerLeft, Math.max(18, columnWidth - shortBadge.length - 1), false)}
          </Text>
          <Text color={theme.muted}>{shortBadge}</Text>
        </Box>
        <Text color={theme.text} wrap="truncate-end">
          {fitText(compactLine1, columnWidth, false)}
        </Text>
        <Box justifyContent="space-between" gap={1}>
          <Text color={theme.muted} wrap="truncate-end">
            {fitText(compactLine2, Math.max(16, columnWidth - moreTag.length - 1), false)}
          </Text>
          <Text color={theme.accent}>{moreTag}</Text>
        </Box>
      </Box>
    );
  }

  // Medium (100x30) or Full (128x34+) layout with ASCII art on the left.
  const asciiWidth = 39;
  const specColWidth = Math.max(24, columnWidth - asciiWidth - 1);
  const labelWidth = specColWidth >= 36 ? 10 : 9;
  const valWidth = Math.max(12, specColWidth - labelWidth);

  const specRows: Array<{ label: string; value: string; highlight?: boolean }> = mediumMode
    ? [
        { label: 'Title', value: displayedTitle },
        ...(college ? [{ label: 'College', value: college }] : []),
        ...(focus ? [{ label: 'Focus', value: focus }] : []),
        ...(linkedin ? [{ label: 'LinkedIn', value: linkedin }] : []),
      ]
    : [
        { label: 'Title', value: displayedTitle },
        ...(college ? [{ label: 'College', value: college }] : []),
        ...(focus ? [{ label: 'Focus', value: focus }] : []),
        ...(linkedin ? [{ label: 'LinkedIn', value: linkedin }] : []),
        ...(uptimeText ? [{ label: 'GH Uptime', value: uptimeText, highlight: true }] : []),
      ];

  const underAscii: string[] = [];
  if (mediumMode) {
    if (location || email) {
      underAscii.push([location, email].filter(Boolean).join(' · '));
    }
    if (uptimeText) {
      underAscii.push(`GH Uptime: ${uptimeText}`);
    } else if (github) {
      underAscii.push(`GitHub: ${github}`);
    }
  } else {
    if (github) underAscii.push(`GitHub: ${github}`);
    else if (location) underAscii.push(`Location: ${location}`);
    if (location && email) underAscii.push(`${location} · ${email}`);
    else if (email) underAscii.push(`Email: ${email}`);
    if (leetcode) underAscii.push(`LC: ${leetcode}`);
  }

  return (
    <Box flexDirection="row" gap={1} flexGrow={1}>
      <Box width={asciiWidth} flexShrink={0} flexDirection="column">
        {AKSHIT_ASCII.map((line, idx) => (
          <Text key={idx} color={theme.primary} bold>
            {line}
          </Text>
        ))}
        {underAscii.map((line, idx) => (
          <Text
            key={`ua-${idx}`}
            color={mediumMode && idx === 1 && uptimeText ? theme.success : theme.muted}
            wrap="truncate-end"
          >
            {fitText(line, asciiWidth, true)}
          </Text>
        ))}
      </Box>

      <Box flexGrow={1} flexDirection="column">
        <Text color={theme.secondary} bold wrap="truncate-end">
          {profile.handle}@zen-folio
        </Text>
        {!mediumMode && (
          <Text color={theme.muted}>{'─'.repeat(Math.min(30, specColWidth))}</Text>
        )}
        {specRows.map((row) => {
          const wrapped =
            row.label === 'Title' || row.label === 'Focus'
              ? wrapTextLines(row.value || ' ', valWidth, valWidth)
              : [fitText(row.value, valWidth, true)];
          return (
            <Box key={row.label} flexDirection="column">
              {wrapped.slice(0, 2).map((chunk, lineIdx) => (
                <Box key={`${row.label}-${lineIdx}`} flexShrink={0}>
                  <Box width={labelWidth} flexShrink={0}>
                    <Text color={theme.accent} bold>
                      {lineIdx === 0 ? row.label : ''}
                    </Text>
                  </Box>
                  <Text color={row.highlight ? theme.success : theme.text} wrap="truncate-end">
                    {chunk}
                  </Text>
                </Box>
              ))}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};
