import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import type { ProfileData, SkillGroup, SkillTag, Theme } from '../types.js';

interface SkillsViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  isActive: boolean;
}

function getTagColor(tag: SkillTag, theme: Theme): string {
  switch (tag) {
    case 'PRIMARY':
      return theme.primary;
    case 'SHIPPED':
      return theme.success;
    case 'ACTIVE':
      return theme.accent;
    default:
      return theme.secondary;
  }
}

interface FlatLine {
  kind: 'group' | 'item' | 'spacer';
  text: string;
  name?: string;
  tag?: SkillTag;
  context?: string;
}

function flattenSkills(groups: SkillGroup[]): FlatLine[] {
  const lines: FlatLine[] = [];
  groups.forEach((group, idx) => {
    lines.push({ kind: 'group', text: `▸ ${group.category}` });
    for (const item of group.items) {
      lines.push({
        kind: 'item',
        text: item.name,
        name: item.name,
        tag: item.tag,
        context: item.context,
      });
    }
    if (idx < groups.length - 1) {
      lines.push({ kind: 'spacer', text: '' });
    }
  });
  return lines;
}

const GroupBox: React.FC<{ group: SkillGroup; theme: Theme }> = ({ group, theme }) => (
  <Box
    flexDirection="column"
    borderStyle="single"
    borderColor={theme.muted}
    paddingX={1}
    width="50%"
  >
    <Text color={theme.secondary} bold>
      ▸ {group.category}
    </Text>
    {group.items.map((skill) => {
      const paddedName = skill.name.padEnd(20);
      const paddedTag = `[${skill.tag}]`.padEnd(10);
      return (
        <Text key={skill.name} wrap="truncate-end">
          <Text color={theme.text}>{paddedName} </Text>
          <Text color={getTagColor(skill.tag, theme)} bold>
            {paddedTag}
          </Text>
          <Text color={theme.muted}> {skill.context}</Text>
        </Text>
      );
    })}
  </Box>
);

export const SkillsView: React.FC<SkillsViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  isActive,
}) => {
  const [scrollOffset, setScrollOffset] = useState(0);

  const useTwoColGrid = viewportWidth >= 96 && viewportHeight >= 20;

  const flatLines = flattenSkills(profile.skills);
  // Reserve 2 lines for header + legend when scrolling.
  const windowSize = Math.max(4, viewportHeight - 2);
  const maxOffset = Math.max(0, flatLines.length - windowSize);
  const needsScroll = !useTwoColGrid && maxOffset > 0;
  const safeOffset = Math.min(scrollOffset, maxOffset);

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

  if (useTwoColGrid) {
    const pairs: SkillGroup[][] = [];
    for (let i = 0; i < profile.skills.length; i += 2) {
      pairs.push(profile.skills.slice(i, i + 2));
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Text color={theme.primary} bold>
          SYSTEM CAPABILITIES &amp; LOADED MODULES
        </Text>

        {pairs.map((pair, rowIdx) => (
          <Box key={rowIdx} flexDirection="row" gap={1}>
            {pair.map((group) => (
              <GroupBox key={group.category} group={group} theme={theme} />
            ))}
          </Box>
        ))}

        <Text color={theme.muted} wrap="truncate-end">
          [PRIMARY] daily driver   [SHIPPED] live in production   [ACTIVE] used in projects
        </Text>
      </Box>
    );
  }

  const visibleLines = needsScroll
    ? flatLines.slice(safeOffset, safeOffset + windowSize)
    : flatLines;

  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between">
        <Text color={theme.primary} bold>
          SYSTEM CAPABILITIES // LSMOD
        </Text>
        {needsScroll && (
          <Text color={theme.muted}>
            [↑/↓ or j/k] {safeOffset + 1}-{Math.min(flatLines.length, safeOffset + windowSize)}/
            {flatLines.length}
          </Text>
        )}
      </Box>

      <Box flexDirection="column" marginTop={needsScroll ? 0 : 1}>
        {visibleLines.map((line, idx) => {
          if (line.kind === 'spacer') {
            return <Text key={`sp-${idx}`}> </Text>;
          }
          if (line.kind === 'group') {
            return (
              <Text key={`grp-${line.text}`} color={theme.secondary} bold>
                {line.text}
              </Text>
            );
          }
          const nameCol = (line.name ?? '').padEnd(20);
          const tag = line.tag ?? 'ACTIVE';
          const tagCol = `[${tag}]`.padEnd(10);
          return (
            <Text key={`it-${line.name}`} wrap="truncate-end">
              <Text color={theme.text}>{nameCol} </Text>
              <Text color={getTagColor(tag, theme)} bold>
                {tagCol}
              </Text>
              <Text color={theme.muted}> {line.context}</Text>
            </Text>
          );
        })}
      </Box>

      {!needsScroll && (
        <Box marginTop={1}>
          <Text color={theme.muted} wrap="truncate-end">
            [PRIMARY] daily driver • [SHIPPED] in prod • [ACTIVE] in projects
          </Text>
        </Box>
      )}
    </Box>
  );
};
