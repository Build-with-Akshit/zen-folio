import React, { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { sanitizeText } from '../remote.js';
import {
  buildIndexedSkills,
  buildLsmodRows,
  computeNameColWidth,
} from '../skillsHelper.js';
import { wrapTextLines } from '../textWrap.js';
import type { ProfileData, Theme } from '../types.js';

interface SkillsViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  isActive: boolean;
  onJumpToProject?: (projectId: string) => void;
}

export const SkillsView: React.FC<SkillsViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  isActive,
  onJumpToProject,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [inspectorNote, setInspectorNote] = useState('');

  const { entries, groups } = useMemo(() => buildIndexedSkills(profile), [profile]);
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, entries.length - 1));
  const selectedSkill = entries[safeSelectedIdx];

  useEffect(() => {
    if (!isActive) {
      setInspectorNote('');
    }
  }, [isActive]);

  const nameColWidth = useMemo(
    () => computeNameColWidth(entries, viewportWidth >= 70 ? 17 : 15),
    [entries, viewportWidth]
  );

  const lsmodRows = useMemo(
    () => buildLsmodRows(groups, viewportWidth, nameColWidth),
    [groups, viewportWidth, nameColWidth]
  );

  const inspectorInnerWidth = Math.max(24, viewportWidth - 4);

  const inspectorContent = useMemo(() => {
    if (!selectedSkill) {
      return {
        evidenceLines: [''],
        projectLines: ['No related projects'],
      };
    }

    const evidencePrefix = 'Used in: ';
    const evidenceLines = wrapTextLines(
      selectedSkill.context || 'Verified in live project repositories.',
      Math.max(12, inspectorInnerWidth - evidencePrefix.length),
      Math.max(12, inspectorInnerWidth - 2)
    );

    const rel = selectedSkill.relatedProjects;
    const numberedProjects =
      rel.length === 0
        ? 'No linked project in portfolio'
        : rel.slice(0, 3).map((p, idx) => `[${idx + 1}] ${sanitizeText(p.name)}`).join('  ');

    const projPrefix = 'Projects: ';
    const projectLines = wrapTextLines(
      numberedProjects,
      Math.max(12, inspectorInnerWidth - projPrefix.length),
      Math.max(12, inspectorInnerWidth - 2)
    );

    return { evidenceLines, projectLines };
  }, [selectedSkill, inspectorInnerWidth]);

  // Inspector frame: 2 border lines + title line + evidence lines + numbered project lines.
  const inspectorTotalRows =
    2 + 1 + inspectorContent.evidenceLines.length + inspectorContent.projectLines.length;
  // Reserve 1 row for the top LSMOD + legend bar.
  const listWindowSize = Math.max(2, viewportHeight - 1 - inspectorTotalRows);
  const maxOffset = Math.max(0, lsmodRows.length - listWindowSize);
  const needsScroll = maxOffset > 0;
  const safeOffset = Math.min(scrollOffset, maxOffset);

  useEffect(() => {
    if (!needsScroll || !selectedSkill) {
      if (scrollOffset !== 0) setScrollOffset(0);
      return;
    }

    const firstRowIdx = lsmodRows.findIndex((r) => r.skillIndex === safeSelectedIdx);
    if (firstRowIdx === -1) return;

    let lastRowIdx = firstRowIdx;
    while (
      lastRowIdx + 1 < lsmodRows.length &&
      lsmodRows[lastRowIdx + 1]?.skillIndex === safeSelectedIdx
    ) {
      lastRowIdx++;
    }

    // Keep group header visible when cursor is on the first skill of a group.
    const anchorTop =
      selectedSkill.itemIndex === 0 &&
      firstRowIdx > 0 &&
      lsmodRows[firstRowIdx - 1]?.kind === 'group'
        ? firstRowIdx - 1
        : firstRowIdx;

    setScrollOffset((prev) => {
      const clampedPrev = Math.min(prev, maxOffset);
      if (anchorTop < clampedPrev) return anchorTop;
      if (lastRowIdx >= clampedPrev + listWindowSize) {
        return Math.min(maxOffset, lastRowIdx - listWindowSize + 1);
      }
      return clampedPrev;
    });
  }, [
    safeSelectedIdx,
    selectedSkill,
    lsmodRows,
    needsScroll,
    listWindowSize,
    maxOffset,
    scrollOffset,
  ]);

  useInput(
    (input, key) => {
      if (!selectedSkill || entries.length === 0) return;

      if (key.downArrow || input === 'j') {
        setSelectedIdx((i) => (i + 1) % entries.length);
        setInspectorNote('');
        return;
      }

      if (key.upArrow || input === 'k') {
        setSelectedIdx((i) => (i - 1 + entries.length) % entries.length);
        setInspectorNote('');
        return;
      }

      if (input === '1' || input === '2' || input === '3') {
        const idx = Number(input) - 1;
        const target = selectedSkill.relatedProjects[idx];
        if (!target) {
          setInspectorNote(
            selectedSkill.relatedProjects.length > 0
              ? `Only [1]–[${Math.min(3, selectedSkill.relatedProjects.length)}] available for ${selectedSkill.name}`
              : 'No linked project to jump to'
          );
          return;
        }
        setInspectorNote('');
        onJumpToProject?.(target.id);
        return;
      }

      if (key.return) {
        const rel = selectedSkill.relatedProjects;
        if (rel.length === 1 && rel[0]) {
          setInspectorNote('');
          onJumpToProject?.(rel[0].id);
        } else if (rel.length > 1) {
          const cap = Math.min(3, rel.length);
          setInspectorNote(viewportWidth >= 60 ? `Press [1]–[${cap}] to jump` : `Use [1]–[${cap}]`);
        } else {
          setInspectorNote('No linked project');
        }
      }
    },
    { isActive }
  );

  if (!selectedSkill) {
    return <Text color={theme.muted}>No skills configured.</Text>;
  }

  const visibleRows = needsScroll
    ? lsmodRows.slice(safeOffset, safeOffset + listWindowSize)
    : lsmodRows;

  const relCount = Math.min(3, selectedSkill.relatedProjects.length);
  const jumpBadge = inspectorNote
    ? inspectorNote
    : relCount === 1
      ? viewportWidth >= 60
        ? '[Enter/1] Open Project'
        : '[Enter/1] Open'
      : relCount > 1
        ? viewportWidth >= 60
          ? `[1-${relCount}] Jump to Project`
          : `[1-${relCount}] Jump`
        : `[${selectedSkill.category}]`;

  const topTitle =
    viewportWidth >= 70 ? 'SYSTEM CAPABILITIES // LSMOD' : 'SKILLS // LSMOD';
  const legendText =
    viewportWidth >= 66
      ? `● shipped in a live project${needsScroll ? ` (${safeSelectedIdx + 1}/${entries.length})` : ''}`
      : `● shipped${needsScroll ? ` (${safeSelectedIdx + 1}/${entries.length})` : ''}`;

  return (
    <Box flexDirection="column" flexGrow={1} justifyContent="space-between">
      <Box flexDirection="column">
        <Box justifyContent="space-between">
          <Text color={theme.primary} bold>
            {topTitle}
          </Text>
          <Text color={theme.success}>
            {legendText}
          </Text>
        </Box>

        <Box flexDirection="column">
          {visibleRows.map((row) => {
            if (row.kind === 'group') {
              return (
                <Text key={row.key} color={theme.secondary} bold>
                  {row.text}
                </Text>
              );
            }

            const selected = isActive && row.skillIndex === safeSelectedIdx;
            if (row.kind === 'skill-head') {
              return (
                <Text key={row.key}>
                  <Text color={selected ? theme.accent : theme.text} bold={selected}>
                    {selected ? '▶ ' : '  '}
                  </Text>
                  <Text color={theme.success}>● </Text>
                  <Text color={selected ? theme.accent : theme.text} bold={selected}>
                    {row.nameCol}{'  '}
                  </Text>
                  <Text color={selected ? theme.primary : theme.muted}>{row.text}</Text>
                </Text>
              );
            }

            return (
              <Text key={row.key} color={selected ? theme.primary : theme.muted}>
                {row.text}
              </Text>
            );
          })}
        </Box>
      </Box>

      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={isActive ? theme.border : theme.muted}
        paddingX={1}
      >
        <Box justifyContent="space-between">
          <Text color={theme.accent} bold>
            {selectedSkill.name}{' '}
            <Text color={theme.success} bold={false}>
              ●
            </Text>
          </Text>
          <Text color={inspectorNote ? theme.accent : theme.muted}>{jumpBadge}</Text>
        </Box>

        {inspectorContent.evidenceLines.map((line, i) => (
          <Text key={`ev-${i}`} color={theme.text}>
            {i === 0 ? (
              <>
                <Text color={theme.secondary} bold>
                  Used in:{' '}
                </Text>
                {line}
              </>
            ) : (
              `  ${line}`
            )}
          </Text>
        ))}

        {inspectorContent.projectLines.map((line, i) => (
          <Text key={`pr-${i}`} color={theme.primary}>
            {i === 0 ? (
              <>
                <Text color={theme.secondary} bold>
                  Projects:{' '}
                </Text>
                {line}
              </>
            ) : (
              `  ${line}`
            )}
          </Text>
        ))}
      </Box>
    </Box>
  );
};
