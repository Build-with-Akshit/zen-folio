import React from 'react';
import { Box, Text } from 'ink';
import type { Project, SkillGroup, Theme } from '../../types.js';
import { fitText } from './layout.js';

interface FeaturedWorkProps {
  projects: Project[];
  skills: SkillGroup[];
  githubUsername: string;
  theme: Theme;
  boxWidth: number;
  compactMode: boolean;
  mode: 'loading' | 'offline';
  showHandleInHeader?: boolean;
  selectedIdx?: number;
  isFocused?: boolean;
}

/**
 * Data-independent Home fallback showing bundled flagship projects and shipped stack
 * while live GitHub telemetry loads or when the visitor is offline without a snapshot.
 */
export const FeaturedWork: React.FC<FeaturedWorkProps> = ({
  projects,
  skills,
  githubUsername,
  theme,
  boxWidth,
  compactMode,
  mode,
  showHandleInHeader = false,
  selectedIdx = 0,
  isFocused = false,
}) => {
  const safeWidth = Math.max(20, boxWidth);
  const items = projects.slice(0, 3);
  const stackSummary = skills
    .flatMap((group) => group.items.map((item) => item.name))
    .slice(0, compactMode ? 5 : 8)
    .join(' · ');

  const title = mode === 'loading' ? 'FEATURED WORK' : 'FEATURED WORK (bundled)';
  const handle = `@${githubUsername}`;
  const headerGap = showHandleInHeader ? handle.length + 1 : 0;

  return (
    <Box width={safeWidth} flexShrink={0} flexDirection="column">
      <Box justifyContent="space-between" width={safeWidth}>
        <Text color={theme.secondary} bold wrap="truncate-end">
          {fitText(title, Math.max(12, safeWidth - headerGap), false)}
        </Text>
        {showHandleInHeader && (
          <Text color={theme.muted} wrap="truncate-end">
            {handle}
          </Text>
        )}
      </Box>

      {items.map((proj, idx) => {
        const selected = isFocused && mode === 'offline' && idx === selectedIdx;
        const marker = selected ? '❯ ' : '▸ ';
        const stackText = proj.stack.slice(0, compactMode ? 2 : 3).join(' · ');

        if (compactMode) {
          const primaryTech = proj.stack[0] ?? '';
          const inline =
            safeWidth < 46
              ? `${marker}${proj.name}${primaryTech ? ` · ${primaryTech}` : ''}`
              : `${marker}${proj.name} · ${proj.tagline}`;
          return (
            <Text key={proj.id} color={selected ? theme.accent : theme.text} bold={selected} wrap="truncate-end">
              {fitText(inline, safeWidth, safeWidth >= 46)}
            </Text>
          );
        }

        const showInlineStack = safeWidth >= 44 && stackText.length > 0;
        const stackReserve = showInlineStack ? Math.min(22, stackText.length + 2) : 0;
        const nameBudget = Math.max(12, safeWidth - stackReserve);

        return (
          <Box key={proj.id} flexDirection="column">
            <Box justifyContent="space-between" width={safeWidth}>
              <Text
                color={selected ? theme.accent : theme.primary}
                bold
                wrap="truncate-end"
              >
                {fitText(`${marker}${proj.name}`, nameBudget, true)}
              </Text>
              {showInlineStack && (
                <Text color={theme.muted} wrap="truncate-end">
                  {fitText(stackText, stackReserve, false)}
                </Text>
              )}
            </Box>
            <Text color={theme.text} wrap="truncate-end">
              {fitText(`  ${proj.tagline}`, safeWidth, true)}
            </Text>
          </Box>
        );
      })}

      <Text color={theme.accent} wrap="truncate-end">
        {fitText(`STACK  ${stackSummary}`, safeWidth, true)}
      </Text>

      <Text color={theme.muted} wrap="truncate-end">
        {fitText(
          mode === 'offline'
            ? 'GitHub stats offline · [r] retry'
            : '[Enter] Projects  •  [r] Refresh',
          safeWidth,
          false
        )}
      </Text>
    </Box>
  );
};
