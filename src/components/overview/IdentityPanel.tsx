import React from 'react';
import { Box, Text } from 'ink';
import {
  type BannerTier,
  FULL_BANNER_WIDTH,
  STANDARD_BANNER_WIDTH,
} from '../../banner.js';
import { sanitizeText } from '../../remote.js';
import { displayWidth, splitGraphemes } from '../../textWrap.js';
import { formatGitHubUptime } from '../../time.js';
import type { ProfileData, Theme } from '../../types.js';
import type { VisitorInfo } from '../../visitor.js';
import type { RemoteSyncStatus } from '../BootScreen.js';
import { AkshitBanner } from './AkshitBanner.js';
import { fitText } from './layout.js';

interface IdentityPanelProps {
  profile: ProfileData;
  theme: Theme;
  visitor: VisitorInfo;
  bannerTier: BannerTier;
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
  noGlow?: boolean;
  noAnim?: boolean;
  isTabActive?: boolean;
  bannerIntroEnabled?: boolean;
  onBannerIntroComplete?: () => void;
  activityGlowFactor?: number;
  telemetryPulseKey?: number;
  sizeKey?: string;
}

function formatVisitorLine(
  visitor: VisitorInfo,
  columnWidth: number,
  rightWidth: number
): string {
  const sep = ' \u00b7 ';
  const base = `${visitor.os}${sep}${visitor.terminal}`;
  const fullNode = `Node ${visitor.node}`;
  const shortNode = visitor.node;
  const th = visitor.theme;
  // Prefer dropping 'Node ' or 'visitor' prefix before ever truncating terminal size or theme.
  const ranked = [
    ...(columnWidth >= 110 ? [`visitor \u2502 ${base}${sep}${fullNode}${sep}${th}`] : []),
    `visitor: ${base}${sep}${fullNode}${sep}${th}`,
    `visitor: ${base}${sep}${shortNode}${sep}${th}`,
    `${base}${sep}${fullNode}${sep}${th}`,
    `${base}${sep}${shortNode}${sep}${th}`,
    `${base}${sep}${th}`,
  ];
  for (const cand of ranked) {
    if (displayWidth(cand) <= rightWidth) {
      return cand;
    }
  }
  return fitText(ranked[ranked.length - 1]!, rightWidth, false);
}

function getLinkPairConfig(rightWidth: number): {
  gap: string;
  labels: readonly [string, string, string, string];
} {
  if (rightWidth >= 49) {
    return { gap: '  ', labels: [' GitHub', ' LinkedIn', ' LeetCode', ' Email'] };
  }
  if (rightWidth >= 46) {
    return { gap: ' ', labels: [' GitHub', ' LinkedIn', ' LeetCode', ' Email'] };
  }
  if (rightWidth >= 33) {
    return { gap: '  ', labels: [' GH', ' LI', ' LC', ' Email'] };
  }
  return { gap: ' ', labels: [' GH', ' LI', ' LC', ' Mail'] };
}

export const IdentityPanel: React.FC<IdentityPanelProps> = ({
  profile,
  theme,
  visitor,
  bannerTier,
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
  noGlow = false,
  noAnim = false,
  isTabActive = true,
  bannerIntroEnabled = false,
  onBannerIntroComplete,
  activityGlowFactor = 1,
  telemetryPulseKey = 0,
  sizeKey = '',
}) => {
  const uptimeText = formatGitHubUptime(createdAt, nowMs, !compactMode, false);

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

  // Compact / Wordmark layout (3 rows max): bold AKSHIT header, full title, hotkey launchers.
  if (compactMode || bannerTier === 'wordmark') {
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

  const activeTier: 'standard' | 'full' = bannerTier;
  const logoWidth = activeTier === 'full' ? FULL_BANNER_WIDTH : STANDARD_BANNER_WIDTH;
  const rightGap = 2;
  const rightWidth = Math.max(22, columnWidth - logoWidth - rightGap);

  // Medium layout (e.g. 100x30): 6-row Hero block left + compact stack right, tagline below.
  if (mediumMode) {
    const visitorLine = showVisitor ? `${visitor.os} · ${visitor.terminal}` : '';
    const taglineCombined = focus ? `${displayedTitle} · ${focus}` : displayedTitle;

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={rightGap}>
          <AkshitBanner
            theme={theme}
            tier={activeTier}
            noGlow={noGlow}
            noAnim={noAnim}
            isTabActive={isTabActive}
            introEnabled={bannerIntroEnabled}
            onIntroComplete={onBannerIntroComplete}
            activityGlowFactor={activityGlowFactor}
            telemetryPulseKey={telemetryPulseKey}
            sizeKey={sizeKey}
          />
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

  // Wide Hero (120x30+ standard / 120x32+ full): banner + balanced identity/hotkey stack.
  const eduFocusLine = focus ? `${college} · ${focus}` : college;
  const metaLine = uptimeText
    ? `${location} · GitHub uptime ${uptimeText}`
    : location;
  const visitorLine = showVisitor ? formatVisitorLine(visitor, columnWidth, rightWidth) : '';
  const { gap, labels } = getLinkPairConfig(rightWidth);

  return (
    <Box flexDirection="row" gap={rightGap} alignItems="center">
      <AkshitBanner
        theme={theme}
        tier={activeTier}
        noGlow={noGlow}
        noAnim={noAnim}
        isTabActive={isTabActive}
        introEnabled={bannerIntroEnabled}
        onIntroComplete={onBannerIntroComplete}
        activityGlowFactor={activityGlowFactor}
        telemetryPulseKey={telemetryPulseKey}
        sizeKey={sizeKey}
      />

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
          <Text color={theme.primary}>{labels[0]}{gap}</Text>
          <Text color={theme.accent} bold>[l]</Text>
          <Text color={theme.primary}>{labels[1]}{gap}</Text>
          <Text color={theme.accent} bold>[c]</Text>
          <Text color={theme.primary}>{labels[2]}{gap}</Text>
          <Text color={theme.accent} bold>[m]</Text>
          <Text color={theme.primary}>{labels[3]}</Text>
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
