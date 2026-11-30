import React from 'react';
import { Box, Text } from 'ink';
import type { Theme } from '../../types.js';
import type { VisitorInfo } from '../../visitor.js';
import { fitText } from './layout.js';

interface VisitorPanelProps {
  visitor: VisitorInfo;
  theme: Theme;
  mode: 'column' | 'strip';
  maxWidth: number;
}

export const VisitorPanel: React.FC<VisitorPanelProps> = ({
  visitor,
  theme,
  mode,
  maxWidth,
}) => {
  if (mode === 'strip') {
    const stripText = fitText(
      `visitor@localhost │ ${visitor.os} · ${visitor.terminal} · Node ${visitor.node} · ${visitor.theme}`,
      maxWidth,
      false
    );
    const prefixLen = 'visitor@localhost'.length;
    return (
      <Box flexShrink={0}>
        <Text color={theme.secondary} bold wrap="truncate-end">
          {stripText.slice(0, prefixLen)}
        </Text>
        <Text color={theme.muted} wrap="truncate-end">
          {stripText.slice(prefixLen)}
        </Text>
      </Box>
    );
  }

  const sepWidth = Math.max(8, maxWidth);
  const labelWidth = 9;
  const valWidth = Math.max(6, maxWidth - labelWidth);

  const rows: Array<[string, string]> = [
    ['OS', visitor.os],
    ['Terminal', visitor.terminal],
    ['Node', visitor.node],
    ['Theme', visitor.theme],
  ];

  return (
    <Box width={maxWidth} flexShrink={0} flexDirection="column">
      <Text color={theme.secondary} bold wrap="truncate-end">
        visitor@localhost
      </Text>
      <Text color={theme.muted}>{'─'.repeat(Math.min(19, sepWidth))}</Text>
      {rows.map(([label, value]) => (
        <Box key={label} flexShrink={0}>
          <Box width={labelWidth} flexShrink={0}>
            <Text color={theme.accent} bold>
              {label}
            </Text>
          </Box>
          <Text color={theme.text} wrap="truncate-end">
            {fitText(value, valWidth, true)}
          </Text>
        </Box>
      ))}
    </Box>
  );
};
