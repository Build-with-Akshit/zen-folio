import React, { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import {
  getAllowedOpenHost,
  safeOpenUrl,
  sanitizeHttpsUrl,
  sanitizeText,
} from '../remote.js';
import { displayWidth, wrapTextLines } from '../textWrap.js';
import { sortAchievementsByDateDesc } from '../time.js';
import type { ProfileData, Theme } from '../types.js';

interface AchievementsViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  isActive: boolean;
}

function formatListDate(cleanDate: string, maxCols: number): string {
  if (!cleanDate) return '—';
  if (displayWidth(cleanDate) <= maxCols) return cleanDate;
  const years = cleanDate.match(/\b\d{4}\b/g);
  if (years && years.length >= 2) {
    const span = `${years[0]}–${years[years.length - 1]}`;
    if (displayWidth(span) <= maxCols) return span;
  }
  return cleanDate.slice(0, maxCols);
}

function padStartDisplay(text: string, targetWidth: number): string {
  const pad = Math.max(0, targetWidth - displayWidth(text));
  return pad > 0 ? ' '.repeat(pad) + text : text;
}

interface MilestoneRow {
  key: string;
  itemIndex: number;
  isHead: boolean;
  indexLabel?: string;
  dateCol?: string;
  hasUrl?: boolean;
  text: string;
  showLinkBadge?: boolean;
}

export const AchievementsView: React.FC<AchievementsViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  isActive,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);

  const items = useMemo(
    () => sortAchievementsByDateDesc(profile.achievements),
    [profile.achievements]
  );
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, items.length - 1));
  const selectedItem = items[safeSelectedIdx];

  useEffect(() => {
    if (!isActive) {
      setStatusMsg('');
      setStatusIsError(false);
    }
  }, [isActive]);

  const dateWidth = 11;
  // Head format: "▶ 01 17 Oct 2026 │ " (19 cols)
  const prefixWidth = 5 + dateWidth + 3;
  const contIndent = ' '.repeat(prefixWidth - 3) + ' │ ';
  const maxLineW = Math.max(24, viewportWidth - 1);
  const allowRowBadge = viewportWidth >= 70;

  const listRows = useMemo<MilestoneRow[]>(() => {
    const rows: MilestoneRow[] = [];
    const titleMaxW = Math.max(12, maxLineW - prefixWidth - (allowRowBadge ? 4 : 0));

    items.forEach((item, itemIndex) => {
      const cleanTitle = sanitizeText(item.title) || 'Milestone';
      const cleanDate = sanitizeText(item.date);
      const hasUrl = Boolean(sanitizeHttpsUrl(item.url));
      const indexLabel = String(itemIndex + 1).padStart(2, '0');
      const dateCol = padStartDisplay(formatListDate(cleanDate, dateWidth), dateWidth);
      const wrapped = wrapTextLines(cleanTitle, titleMaxW, titleMaxW);

      wrapped.forEach((line, lineIdx) => {
        const isHead = lineIdx === 0;
        const showLinkBadge =
          allowRowBadge &&
          hasUrl &&
          isHead &&
          prefixWidth + displayWidth(line) + 4 <= maxLineW;

        rows.push({
          key: `ms-${itemIndex}-${lineIdx}`,
          itemIndex,
          isHead,
          ...(isHead ? { indexLabel, dateCol, hasUrl } : {}),
          showLinkBadge,
          text: isHead ? line : contIndent + line,
        });
      });
    });

    return rows;
  }, [items, maxLineW, prefixWidth, contIndent, allowRowBadge]);

  const inspectorInnerW = Math.max(24, viewportWidth - 4);
  const compact = viewportHeight <= 14;
  const spacious = viewportHeight >= 22;
  const folderUrl = sanitizeHttpsUrl(profile.links.certificates);

  const inspectorLayout = useMemo(() => {
    if (!selectedItem) {
      return {
        titleLines: ['No milestones configured'],
        fileLines: [''],
        vaultLines: [] as string[],
        dateLabel: '',
      };
    }

    const slotPrefix = `[${String(safeSelectedIdx + 1).padStart(2, '0')}] `;
    const cleanTitle = sanitizeText(selectedItem.title) || 'Milestone';
    const cleanDate = sanitizeText(selectedItem.date) || 'Undated';
    const rightSpace = compact ? 0 : displayWidth(cleanDate) + 4;
    const titleLines = wrapTextLines(
      `${slotPrefix}${cleanTitle}`,
      Math.max(12, inspectorInnerW - rightSpace),
      Math.max(12, inspectorInnerW)
    );

    const certUrl = sanitizeHttpsUrl(selectedItem.url);
    const certText = certUrl ?? 'No certificate link attached';
    const filePrefix = 'File  ▸ ';
    const fileLines = wrapTextLines(
      certText,
      Math.max(12, inspectorInnerW - filePrefix.length),
      Math.max(12, inspectorInnerW - 2)
    );

    const vaultLines =
      spacious && folderUrl
        ? wrapTextLines(
            folderUrl,
            Math.max(12, inspectorInnerW - 8),
            Math.max(12, inspectorInnerW - 2)
          )
        : [];

    return { titleLines, fileLines, vaultLines, dateLabel: cleanDate };
  }, [selectedItem, safeSelectedIdx, inspectorInnerW, compact, spacious, folderUrl]);

  const statusText = statusMsg ? `${statusIsError ? '✗' : '✓'} ${statusMsg}` : '';
  const statusLines = useMemo(
    () => (statusText ? wrapTextLines(statusText, Math.max(20, viewportWidth - 1)) : []),
    [statusText, viewportWidth]
  );

  const dividerRows = compact ? 0 : 1;
  const gapRows = spacious ? 1 : 0;
  const inspectorTotalRows =
    2 +
    inspectorLayout.titleLines.length +
    inspectorLayout.fileLines.length +
    inspectorLayout.vaultLines.length;
  const listWindowSize = Math.max(
    2,
    viewportHeight - 1 - dividerRows - gapRows - inspectorTotalRows - statusLines.length
  );
  const maxOffset = Math.max(0, listRows.length - listWindowSize);
  const needsScroll = maxOffset > 0;
  const safeOffset = Math.min(scrollOffset, maxOffset);

  useEffect(() => {
    if (!needsScroll) {
      if (scrollOffset !== 0) setScrollOffset(0);
      return;
    }

    const firstRowIdx = listRows.findIndex((r) => r.itemIndex === safeSelectedIdx);
    if (firstRowIdx === -1) return;

    let lastRowIdx = firstRowIdx;
    while (
      lastRowIdx + 1 < listRows.length &&
      listRows[lastRowIdx + 1]?.itemIndex === safeSelectedIdx
    ) {
      lastRowIdx++;
    }

    setScrollOffset((prev) => {
      const clampedPrev = Math.min(prev, maxOffset);
      if (firstRowIdx < clampedPrev) return firstRowIdx;
      if (lastRowIdx >= clampedPrev + listWindowSize) {
        return Math.min(maxOffset, lastRowIdx - listWindowSize + 1);
      }
      return clampedPrev;
    });
  }, [safeSelectedIdx, listRows, needsScroll, listWindowSize, maxOffset, scrollOffset]);

  const openDriveLink = (rawUrl: string | undefined, missingMsg: string) => {
    const cleanUrl = sanitizeHttpsUrl(rawUrl);
    if (!cleanUrl) {
      setStatusIsError(true);
      setStatusMsg(missingMsg);
      return;
    }
    const host = getAllowedOpenHost(cleanUrl);
    if (!host) {
      setStatusIsError(true);
      setStatusMsg('Blocked unapproved certificate URL host');
      return;
    }
    setStatusIsError(false);
    setStatusMsg(`Opening ${cleanUrl}`);
    void safeOpenUrl(cleanUrl).then((ok) => {
      if (!ok) {
        setStatusIsError(true);
        setStatusMsg(`Could not open ${cleanUrl}`);
      }
    });
  };

  useInput(
    (input, key) => {
      if (!selectedItem || items.length === 0) return;

      if (key.downArrow || input === 'j') {
        setSelectedIdx((i) => (i + 1) % items.length);
        setStatusMsg('');
        setStatusIsError(false);
        return;
      }

      if (key.upArrow || input === 'k') {
        setSelectedIdx((i) => (i - 1 + items.length) % items.length);
        setStatusMsg('');
        setStatusIsError(false);
        return;
      }

      if (input === 'f') {
        openDriveLink(profile.links.certificates, 'No certificates folder configured');
        return;
      }

      if (key.return || input === 'o') {
        openDriveLink(selectedItem.url, 'No certificate link attached to this record');
      }
    },
    { isActive }
  );

  if (!selectedItem) {
    return <Text color={theme.muted}>No achievements or certifications configured.</Text>;
  }

  const visibleRows = needsScroll
    ? listRows.slice(safeOffset, safeOffset + listWindowSize)
    : listRows;

  const headerTitle =
    viewportWidth >= 66 ? 'ACHIEVEMENTS & CERTIFICATIONS' : 'MILESTONES';
  const headerHint = isActive
    ? viewportWidth >= 60
      ? '[↑↓] Pick • [Enter/o] Cert • [f] Folder'
      : `[↑↓] ${safeSelectedIdx + 1}/${items.length} • [o] Cert • [f] Dir`
    : viewportWidth >= 60
      ? `[Enter/→] Browse • ${items.length} certs`
      : '[Enter/→] Browse';

  return (
    <Box flexDirection="column" flexGrow={1} justifyContent="space-between">
      <Box flexDirection="column">
        <Box justifyContent="space-between">
          <Text color={theme.primary} bold>
            {headerTitle}
          </Text>
          <Text color={isActive ? theme.accent : theme.muted}>
            {headerHint}
          </Text>
        </Box>

        {!compact && (
          <Text color={theme.muted}>{'─'.repeat(Math.max(10, viewportWidth))}</Text>
        )}

        <Box flexDirection="column" marginTop={spacious ? 1 : 0}>
          {visibleRows.map((row) => {
            const selected = isActive && row.itemIndex === safeSelectedIdx;
            if (row.isHead) {
              return (
                <Box key={row.key} justifyContent="space-between">
                  <Text>
                    <Text color={selected ? theme.accent : theme.muted} bold={selected}>
                      {selected ? '▶ ' : '  '}
                      {row.indexLabel}{' '}
                    </Text>
                    <Text color={selected ? theme.accent : theme.secondary} bold={selected}>
                      {row.dateCol}
                    </Text>
                    <Text color={theme.muted}> │ </Text>
                    <Text color={selected ? theme.primary : theme.text} bold={selected}>
                      {row.text}
                    </Text>
                  </Text>
                  {row.showLinkBadge && (
                    <Text color={selected ? theme.accent : theme.muted}>[↗]</Text>
                  )}
                </Box>
              );
            }

            return (
              <Text key={row.key} color={selected ? theme.primary : theme.text} bold={selected}>
                {row.text}
              </Text>
            );
          })}
        </Box>
      </Box>

      <Box flexDirection="column">
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={isActive ? theme.border : theme.muted}
          paddingX={1}
        >
          {inspectorLayout.titleLines.map((line, i) =>
            i === 0 ? (
              <Box key={`t-${i}`} justifyContent="space-between">
                <Text color={theme.accent} bold>
                  {line}
                </Text>
                {!compact && (
                  <Text color={theme.success} bold>
                    {inspectorLayout.dateLabel}
                  </Text>
                )}
              </Box>
            ) : (
              <Text key={`t-${i}`} color={theme.accent} bold>
                {line}
              </Text>
            )
          )}

          {inspectorLayout.fileLines.map((line, i) => (
            <Text key={`f-${i}`} color={theme.primary}>
              {i === 0 ? (
                <>
                  <Text color={theme.secondary} bold>
                    File  ▸{' '}
                  </Text>
                  {line}
                </>
              ) : (
                `  ${line}`
              )}
            </Text>
          ))}

          {inspectorLayout.vaultLines.map((line, i) => (
            <Text key={`v-${i}`} color={theme.muted}>
              {i === 0 ? (
                <>
                  <Text color={theme.secondary} bold>
                    Vault ▸{' '}
                  </Text>
                  {line}
                </>
              ) : (
                `  ${line}`
              )}
            </Text>
          ))}
        </Box>

        {statusLines.map((line, i) => (
          <Text key={`s-${i}`} color={statusIsError ? theme.danger : theme.success}>
            {line}
          </Text>
        ))}
      </Box>
    </Box>
  );
};
