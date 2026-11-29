import React, { useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { getAllowedOpenHost, safeOpenUrl } from '../remote.js';
import type { ProfileData, Theme } from '../types.js';

interface ProjectsViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  isFocused: boolean;
  selectedProjectId?: string;
  onSelectProjectId?: (id: string) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  isFocused,
  selectedProjectId,
  onSelectProjectId,
}) => {
  const [localSelectedId, setLocalSelectedId] = useState(() => profile.projects[0]?.id ?? '');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setStatusMsg('');
  }, [selectedProjectId]);

  const projects = profile.projects;
  const activeId = selectedProjectId ?? localSelectedId;
  const foundIdx = projects.findIndex((p) => p.id === activeId);
  const safeIdx = foundIdx >= 0 ? foundIdx : 0;
  const selected = projects[safeIdx];

  const compact = viewportHeight < 15;
  const listWidth = viewportWidth >= 70 ? 25 : 21;

  useInput(
    (input, key) => {
      if (!selected || projects.length === 0) return;

      if (key.upArrow || input === 'k') {
        const nextIdx = safeIdx > 0 ? safeIdx - 1 : projects.length - 1;
        const nextProj = projects[nextIdx];
        if (nextProj) {
          setLocalSelectedId(nextProj.id);
          onSelectProjectId?.(nextProj.id);
        }
        setStatusMsg('');
        return;
      }

      if (key.downArrow || input === 'j') {
        const nextIdx = safeIdx < projects.length - 1 ? safeIdx + 1 : 0;
        const nextProj = projects[nextIdx];
        if (nextProj) {
          setLocalSelectedId(nextProj.id);
          onSelectProjectId?.(nextProj.id);
        }
        setStatusMsg('');
        return;
      }

      if (input === 'l') {
        if (!selected.liveUrl) {
          setStatusMsg('No deployed live link configured for this project');
          return;
        }
        const liveUrl = selected.liveUrl;
        const host = getAllowedOpenHost(liveUrl);
        if (!host) {
          setStatusMsg('Blocked unapproved live URL host');
          return;
        }
        setStatusMsg(`Opening ${liveUrl}`);
        void safeOpenUrl(liveUrl).then((ok) => {
          if (!ok) setStatusMsg(`Could not open ${liveUrl}`);
        });
        return;
      }

      if (key.return || input === 'o') {
        const host = getAllowedOpenHost(selected.repoUrl);
        if (!host) {
          setStatusMsg('Blocked unapproved repository URL host');
          return;
        }
        setStatusMsg(`Opening ${selected.repoUrl}`);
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
    ? `[↑↓] Select • [Enter/o] GitHub${selected.liveUrl ? ' • [l] Live' : ''} • [Esc/←] Nav`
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
          <Text>
            <Text color={theme.accent} bold>
              {selected.name}
            </Text>
            <Text color={theme.muted}> : </Text>
            <Text color={theme.secondary}>{selected.tagline}</Text>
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
        <Text color={theme.success}>
          ✓ {statusMsg}
        </Text>
      )}
    </Box>
  );
};
