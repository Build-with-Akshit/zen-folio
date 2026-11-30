import React from 'react';
import { Box, Text } from 'ink';
import { sanitizeText } from '../../remote.js';
import { displayWidth } from '../../textWrap.js';
import { formatRelativeTime } from '../../time.js';
import type { GitHubRepoSummary, Theme } from '../../types.js';
import { fitText } from './layout.js';

interface RepoIndexProps {
  repos: GitHubRepoSummary[];
  updatedAt: string;
  theme: Theme;
  maxRepos: number;
  selectedIdx: number;
  isFocused: boolean;
  boxWidth: number;
  compactMode: boolean;
  cursorHint?: string;
  actionNote?: string;
}

const FIXED_LANG_WIDTH = 10;
const FIXED_TIME_WIDTH = 4;
const FIXED_STAR_WIDTH = 4;

export const RepoIndex: React.FC<RepoIndexProps> = ({
  repos,
  updatedAt,
  theme,
  maxRepos,
  selectedIdx,
  isFocused,
  boxWidth,
  compactMode,
  cursorHint,
  actionNote,
}) => {
  const safeSelected = Math.max(0, Math.min(selectedIdx, Math.max(0, repos.length - 1)));
  const maxStart = Math.max(0, repos.length - maxRepos);
  const scrollOffset =
    repos.length <= maxRepos
      ? 0
      : Math.min(maxStart, Math.max(0, safeSelected - maxRepos + 1));
  const visibleRepos = repos.slice(scrollOffset, scrollOffset + maxRepos);
  const hiddenBelow = Math.max(0, repos.length - (scrollOffset + visibleRepos.length));
  const hiddenAbove = scrollOffset;

  const hasStars = visibleRepos.some((r) => r.stars > 0);
  const hasAge = visibleRepos.some((r) => Boolean(r.pushedAt));
  const widestName = visibleRepos.reduce((max, r) => Math.max(max, displayWidth(r.name)), 10);

  // Prefix " ❯ " is 3 cols (width 1 each, avoiding width-2 glyphs like '▶').
  const prefixWidth = 3;
  const starWidth = hasStars ? FIXED_STAR_WIDTH : 0;
  const minNameNeed = Math.min(20, widestName);

  // Drop priority when space is tight: keep full repo names first; drop time, then language.
  const canFit = (showLang: boolean, showTime: boolean): boolean => {
    const needed =
      prefixWidth +
      minNameNeed +
      1 +
      (showLang ? FIXED_LANG_WIDTH : 0) +
      starWidth +
      (showTime ? FIXED_TIME_WIDTH : 0);
    return needed <= boxWidth;
  };

  const showTime = hasAge && canFit(true, true);
  const showLang = canFit(true, showTime);

  const tailWidth =
    1 +
    (showLang ? FIXED_LANG_WIDTH : 0) +
    starWidth +
    (showTime ? FIXED_TIME_WIDTH : 0);
  const maxAvailableName = Math.max(8, boxWidth - prefixWidth - tailWidth);
  const nameColWidth = Math.min(maxAvailableName, Math.max(12, Math.min(24, widestName + 1)));

  return (
    <Box width={boxWidth} flexGrow={1} flexDirection="column">
      <Text color={isFocused ? theme.primary : theme.secondary} bold wrap="truncate-end">
        {fitText(boxWidth >= 34 ? 'BUILD INDEX (recent push)' : 'BUILD INDEX', boxWidth, false)}
      </Text>

      {visibleRepos.length === 0 ? (
        <Text color={theme.muted}>No public non-fork repos.</Text>
      ) : (
        visibleRepos.map((repo, idx) => {
          const actualIdx = scrollOffset + idx;
          const active = isFocused && actualIdx === safeSelected;
          // Use '❯' (string-width 1) instead of '▶' (string-width 2) so active row never overflows.
          const marker = active ? '❯' : '▸';
          const nameCol = fitText(repo.name, nameColWidth, false).padEnd(nameColWidth + 1);
          // Bug 1 fix: never invent "Docs" when language is null — keep blank.
          const rawLang = repo.language ? sanitizeText(repo.language) : '';
          const langCol = showLang
            ? rawLang
              ? fitText(rawLang, FIXED_LANG_WIDTH, false).padEnd(FIXED_LANG_WIDTH)
              : ' '.repeat(FIXED_LANG_WIDTH)
            : '';
          // Bug 2 fix: only display stars when > 0.
          const starCol =
            starWidth > 0
              ? repo.stars > 0
                ? ` ★${repo.stars}`.padEnd(starWidth)
                : ' '.repeat(starWidth)
              : '';
          const age = showTime ? formatRelativeTime(repo.pushedAt, updatedAt, true) : '';
          const ageCol = showTime ? age.padStart(FIXED_TIME_WIDTH) : '';

          return (
            <Text key={repo.name} wrap="truncate-end">
              <Text color={active ? theme.accent : theme.primary} bold={active}>
                {` ${marker} ${nameCol}`}
              </Text>
              {langCol && <Text color={theme.muted}>{langCol}</Text>}
              {starCol && <Text color={theme.accent}>{starCol}</Text>}
              {ageCol && <Text color={theme.secondary}>{ageCol}</Text>}
            </Text>
          );
        })
      )}

      {(hiddenBelow > 0 || hiddenAbove > 0) && (
        <Text color={theme.accent} wrap="truncate-end">
          {hiddenAbove > 0 && hiddenBelow > 0
            ? ` ▲ +${hiddenAbove}  ▼ +${hiddenBelow} more`
            : hiddenBelow > 0
              ? ` ▼ +${hiddenBelow} more`
              : ` ▲ +${hiddenAbove} above`}
        </Text>
      )}

      {actionNote ? (
        <Text color={theme.success} wrap="truncate-end">
          {fitText(actionNote, boxWidth, false)}
        </Text>
      ) : (
        <Box flexDirection="column" marginTop={compactMode ? 0 : 1}>
          <Text color={theme.muted} wrap="truncate-end">
            {fitText(
              compactMode ? '[Enter] info [o] open' : '[Enter] Details  [o] Open GitHub',
              boxWidth,
              false
            )}
          </Text>
          {compactMode && cursorHint && (
            <Text color={theme.accent} wrap="truncate-end">
              {fitText(cursorHint, boxWidth, false)}
            </Text>
          )}
          {compactMode && (
            <Text color={theme.muted} wrap="truncate-end">
              {'0 '}
              <Text color={theme.success}>░▒▓█</Text>
              {' activity'}
            </Text>
          )}
        </Box>
      )}
    </Box>
  );
};
