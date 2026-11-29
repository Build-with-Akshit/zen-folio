import React, { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import {
  getAllowedOpenHost,
  safeOpenUrl,
  sanitizeHttpsUrl,
  sanitizeText,
} from '../remote.js';
import { displayWidth, padEndDisplay, wrapTextLines } from '../textWrap.js';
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

interface MilestoneRow {
  key: string;
  itemIndex: number;
  isHead: boolean;
  dateCol?: string;
  hasDate?: boolean;
  text: string;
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

  const items = profile.achievements;
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, items.length - 1));
  const selectedItem = items[safeSelectedIdx];

  useEffect(() => {
    if (!isActive) {
      setStatusMsg('');
      setStatusIsError(false);
    }
  }, [isActive]);

  const dateWidth = 11;
  // Prefix width on head row: "▶ [17 Oct 2026] " (16 chars)
  const prefixWidth = 2 + 1 + dateWidth + 2;
  const contIndent = ' '.repeat(prefixWidth);

  const listRows = useMemo<MilestoneRow[]>(() => {
    const rows: MilestoneRow[] = [];
    const maxLineW = Math.max(24, viewportWidth - 1);
    const titleFirstW = Math.max(12, maxLineW - prefixWidth);
    const titleContW = Math.max(12, maxLineW - prefixWidth);

    items.forEach((item, itemIndex) => {
      const cleanTitle = sanitizeText(item.title) || 'Milestone';
      const cleanDate = sanitizeText(item.date);
      const dateCol = padEndDisplay(formatListDate(cleanDate, dateWidth), dateWidth);
      const wrapped = wrapTextLines(cleanTitle, titleFirstW, titleContW);

      wrapped.forEach((line, lineIdx) => {
        rows.push({
          key: `ms-${itemIndex}-${lineIdx}`,
          itemIndex,
          isHead: lineIdx === 0,
          ...(lineIdx === 0 ? { dateCol, hasDate: Boolean(cleanDate) } : {}),
          text: lineIdx === 0 ? line : contIndent + line,
        });
      });
    });

    return rows;
  }, [items, viewportWidth, prefixWidth, contIndent]);

  const inspectorInnerW = Math.max(24, viewportWidth - 4);
  const compact = viewportHeight <= 13;

  const inspectorLayout = useMemo(() => {
    if (!selectedItem) {
      return {
        titleLines: ['No milestones configured'],
        certLines: [''],
        dateLabel: '',
      };
    }

    const cleanTitle = sanitizeText(selectedItem.title) || 'Milestone';
    const cleanDate = sanitizeText(selectedItem.date);
    const dateBadge = cleanDate ? `[${cleanDate}]` : '[Undated]';
    const rightSpace = compact ? 0 : dateBadge.length + 2;
    const titleLines = wrapTextLines(
      cleanTitle,
      Math.max(12, inspectorInnerW - rightSpace),
      Math.max(12, inspectorInnerW)
    );

    const certUrl = sanitizeHttpsUrl(selectedItem.url);
    const certText = certUrl ?? 'No certificate link attached';
    const certPrefix = 'Cert: ';
    const certLines = wrapTextLines(
      certText,
      Math.max(12, inspectorInnerW - certPrefix.length),
      Math.max(12, inspectorInnerW - 2)
    );

    return { titleLines, certLines, dateLabel: dateBadge };
  }, [selectedItem, inspectorInnerW, compact]);

  const bottomText = statusMsg
    ? `${statusIsError ? '✗' : '✓'} ${statusMsg}`
    : compact
      ? `[f] All certs folder • [Enter/o] Open cert`
      : `[f] Open all certificates folder • [Enter/o] Open selected cert`;
  const bottomLines = useMemo(
    () => wrapTextLines(bottomText, Math.max(20, viewportWidth - 1)),
    [bottomText, viewportWidth]
  );

  const inspectorTotalRows =
    2 + inspectorLayout.titleLines.length + inspectorLayout.certLines.length;
  // Reserve 1 header row + inspector height + bottom folder/status line(s).
  const listWindowSize = Math.max(
    2,
    viewportHeight - 1 - inspectorTotalRows - bottomLines.length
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
    viewportWidth >= 66 ? 'ACHIEVEMENTS & CERTIFICATIONS' : 'MILESTONES & CERTS';
  const headerRight = needsScroll
    ? `[↑↓] ${safeSelectedIdx + 1}/${items.length} • [f] Folder`
    : isActive
      ? '[↑↓] Pick • [Enter/o] Cert • [f] Folder'
      : '[Enter/→/l] Browse certs';

  return (
    <Box flexDirection="column" flexGrow={1} justifyContent="space-between">
      <Box flexDirection="column">
        <Box justifyContent="space-between">
          <Text color={theme.primary} bold>
            {headerTitle}
          </Text>
          <Text color={isActive ? theme.accent : theme.muted}>{headerRight}</Text>
        </Box>

        <Box flexDirection="column">
          {visibleRows.map((row) => {
            const selected = isActive && row.itemIndex === safeSelectedIdx;
            if (row.isHead) {
              return (
                <Text key={row.key}>
                  <Text color={selected ? theme.accent : theme.text} bold={selected}>
                    {selected ? '▶ ' : '  '}
                  </Text>
                  <Text color={row.hasDate ? theme.accent : theme.muted} bold>
                    [{row.dateCol}]
                  </Text>
                  <Text color={selected ? theme.primary : theme.text} bold={selected}>
                    {' '}
                    {row.text}
                  </Text>
                </Text>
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
                  <Text color={theme.secondary}>{inspectorLayout.dateLabel}</Text>
                )}
              </Box>
            ) : (
              <Text key={`t-${i}`} color={theme.accent} bold>
                {line}
              </Text>
            )
          )}

          {inspectorLayout.certLines.map((line, i) => (
            <Text key={`c-${i}`} color={theme.primary}>
              {i === 0 ? (
                <>
                  <Text color={theme.secondary} bold>
                    Cert:{' '}
                  </Text>
                  {line}
                </>
              ) : (
                `  ${line}`
              )}
            </Text>
          ))}
        </Box>

        {bottomLines.map((line, i) => (
          <Text
            key={`b-${i}`}
            color={statusMsg ? (statusIsError ? theme.danger : theme.success) : theme.muted}
          >
            {line}
          </Text>
        ))}
      </Box>
    </Box>
  );
};
