import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { safeOpenUrl } from '../remote.js';
import type { ProfileData, Theme } from '../types.js';

interface ProjectsViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  isFocused: boolean;
}

function isCtrlEnter(input: string, key: { ctrl: boolean; return: boolean }): boolean {
  return (
    (key.ctrl && key.return) ||
    input === '\n' ||
    input === '[13;5u' ||
    input === '[27;5;13~'
  );
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  isFocused,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  const projects = profile.projects;
  const safeIdx = Math.min(selectedIndex, Math.max(0, projects.length - 1));
  const selected = projects[safeIdx];

  const compact = viewportHeight < 15;
  const listWidth = viewportWidth >= 70 ? 25 : 19;

  useInput(
    (input, key) => {
      if (!selected || projects.length === 0) return;

      if (key.upArrow || input === 'k') {
        setSelectedIndex((i) => (i > 0 ? i - 1 : projects.length - 1));
        setStatusMsg('');
        return;
      }

      if (key.downArrow || input === 'j') {
        setSelectedIndex((i) => (i < projects.length - 1 ? i + 1 : 0));
        setStatusMsg('');
        return;
      }

      if (isCtrlEnter(input, key) || input === 'l') {
        if (!selected.liveUrl) {
          setStatusMsg('No deployed live link configured for this project');
          return;
        }
        const liveUrl = selected.liveUrl;
        setStatusMsg(`Opening live demo: ${liveUrl}`);
        void safeOpenUrl(liveUrl).then((ok) => {
          if (!ok) setStatusMsg(`Could not open ${liveUrl}`);
        });
        return;
      }

      if (key.return || input === 'o') {
        setStatusMsg(`Opening GitHub: ${selected.repoUrl}`);
        void safeOpenUrl(selected.repoUrl).then((ok) => {
          if (!ok) setStatusMsg(`Could not open ${selected.repoUrl}`);
        });
      }
    },
    { isActive: isFocused }
  );

  if (!selected) {
    return <Text color={theme.muted}>No projects configured.</Text>;
  }

  const visibleHighlights = compact ? selected.highlights.slice(0, 2) : selected.highlights;
  const langSummary = selected.languages
    ?.map((l) => `${l.name} ${l.percent}%`)
    .join(' • ');

  const hintText = isFocused
    ? `[↑↓] Select • [Enter] GitHub${selected.liveUrl ? ' • [Ctrl+Enter/l] Live' : ''} • [Esc/←] Nav`
    : 'Press [Enter] or [→] to enter projects menu';

  return (
    <Box flexDirection="column" flexGrow={1}>
      <Box justifyContent="space-between" gap={1}>
        <Box flexShrink={0}>
          <Text color={theme.primary} bold>
            PROJECTS
          </Text>
        </Box>
        <Text color={isFocused ? theme.accent : theme.muted} wrap="truncate-end">
          {hintText}
        </Text>
      </Box>

      <Box flexDirection="row" gap={1} flexGrow={1} marginTop={compact ? 0 : 1}>
        <Box
          width={listWidth}
          flexShrink={0}
          flexDirection="column"
          borderStyle="round"
          borderColor={isFocused ? theme.border : theme.muted}
          paddingX={1}
        >
          {projects.map((proj, idx) => {
            const active = idx === safeIdx;
            return (
              <Text
                key={proj.id}
                color={active ? theme.primary : theme.text}
                bold={active}
                wrap="truncate-end"
              >
                {active ? '▶ ' : '  '}
                {proj.name}
              </Text>
            );
          })}
        </Box>

        <Box
          flexGrow={1}
          flexDirection="column"
          borderStyle="round"
          borderColor={isFocused ? theme.accent : theme.muted}
          paddingX={1}
        >
          <Text color={theme.accent} bold wrap="truncate-end">
            {selected.name}
          </Text>
          <Text color={theme.secondary} wrap="truncate-end">
            {selected.tagline}
          </Text>

          {!compact && (
            <Box marginTop={1}>
              <Text color={theme.text}>{selected.description}</Text>
            </Box>
          )}

          <Box flexDirection="column" marginTop={compact ? 0 : 1}>
            {visibleHighlights.map((highlight, idx) => (
              <Text key={idx} color={theme.text} wrap="truncate-end">
                • {highlight}
              </Text>
            ))}
          </Box>

          <Box marginTop={compact ? 0 : 1} flexDirection="column">
            <Text color={theme.primary} wrap="truncate-end">
              {selected.stack.map((t) => `[${t}]`).join(' ')}
            </Text>
            {langSummary && (
              <Text color={theme.muted} wrap="truncate-end">
                Code: {langSummary}
              </Text>
            )}
            {selected.liveUrl && !compact && (
              <Text color={theme.success} wrap="truncate-end">
                Live: {selected.liveUrl}
              </Text>
            )}
          </Box>
        </Box>
      </Box>

      {statusMsg && (
        <Text color={theme.success} wrap="truncate-end">
          ✓ {statusMsg}
        </Text>
      )}
    </Box>
  );
};
