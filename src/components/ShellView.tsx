import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { safeOpenEmail, safeOpenUrl } from '../remote.js';
import type { ProfileData, Theme, ThemeId } from '../types.js';
import { AKSHIT_ASCII } from './overview/IdentityPanel.js';

interface ShellLine {
  kind: 'cmd' | 'out' | 'accent' | 'error';
  text: string;
}

interface ShellViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportHeight: number;
  shellLocked: boolean;
  onSwitchTheme: (target?: ThemeId) => ThemeId;
  onExitShellMode: () => void;
}

const KNOWN_COMMANDS = [
  'help',
  'whoami',
  'links',
  'skills',
  'projects',
  'achievements',
  'open github',
  'open linkedin',
  'open leetcode',
  'open email',
  'open dropthing',
  'open ip-map',
  'neofetch',
  'theme',
  'sudo hire akshit',
  'clear',
  'exit',
];

export const ShellView: React.FC<ShellViewProps> = ({
  profile,
  theme,
  viewportHeight,
  shellLocked,
  onSwitchTheme,
  onExitShellMode,
}) => {
  const [input, setInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [lines, setLines] = useState<ShellLine[]>([
    {
      kind: 'accent',
      text: 'zen-folio mini-shell. Type "help" for commands, [Tab] to complete, [Esc] to return.',
    },
  ]);

  const appendOutput = (cmd: string, newLines: ShellLine[]) => {
    setLines((prev) =>
      [...prev, { kind: 'cmd' as const, text: `$ ${cmd}` }, ...newLines].slice(-40)
    );
  };

  const resolveOpenTarget = (
    target: string
  ): { label: string; kind: 'url' | 'email'; value: string } | null => {
    switch (target) {
      case 'github':
        return { label: 'GitHub', kind: 'url', value: profile.links.github };
      case 'linkedin':
        return { label: 'LinkedIn', kind: 'url', value: profile.links.linkedin };
      case 'leetcode':
        return profile.links.leetcode
          ? { label: 'LeetCode', kind: 'url', value: profile.links.leetcode }
          : null;
      case 'email':
        return { label: 'Email client', kind: 'email', value: profile.links.email };
      case 'ip-map':
      case 'ip-map-counter': {
        const proj = profile.projects.find((p) => p.id === 'ip-map-counter');
        return proj ? { label: proj.name, kind: 'url', value: proj.liveUrl ?? proj.repoUrl } : null;
      }
      case 'profile-apis': {
        const proj = profile.projects.find((p) => p.id === 'profile-apis');
        return proj ? { label: proj.name, kind: 'url', value: proj.liveUrl ?? proj.repoUrl } : null;
      }
      case 'dropthing': {
        const proj = profile.projects.find((p) => p.id === 'dropthing');
        return proj ? { label: proj.name, kind: 'url', value: proj.liveUrl ?? proj.repoUrl } : null;
      }
      default:
        return null;
    }
  };

  const execute = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;

    setCmdHistory((prev) => [...prev.slice(-25), trimmed]);
    setHistoryIdx(-1);

    const lower = trimmed.toLowerCase();
    const parts = lower.split(/\s+/);
    const base = parts[0] ?? '';
    const arg = parts.slice(1).join(' ');

    if (lower === 'clear') {
      setLines([]);
      return;
    }

    if (lower === 'exit') {
      onExitShellMode();
      return;
    }

    if (lower === 'help') {
      appendOutput(trimmed, [
        { kind: 'out', text: 'whoami | links | skills | projects | achievements' },
        { kind: 'out', text: 'open <github|linkedin|leetcode|email|dropthing|ip-map>' },
        { kind: 'out', text: 'neofetch | theme [cyber-zen|matrix|breach] | sudo hire akshit' },
        { kind: 'out', text: 'clear | exit' },
      ]);
      return;
    }

    if (lower === 'whoami') {
      appendOutput(trimmed, [
        { kind: 'accent', text: `${profile.name} — ${profile.college}` },
        { kind: 'out', text: profile.role },
        { kind: 'out', text: profile.status },
      ]);
      return;
    }

    if (lower === 'links') {
      const out: ShellLine[] = [
        { kind: 'out', text: `GitHub:   ${profile.links.github}` },
        { kind: 'out', text: `LinkedIn: ${profile.links.linkedin}` },
        { kind: 'out', text: `Email:    ${profile.links.email}` },
      ];
      if (profile.links.leetcode) {
        out.push({ kind: 'out', text: `LeetCode: ${profile.links.leetcode}` });
      }
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'skills') {
      const out: ShellLine[] = profile.skills.map((group) => ({
        kind: 'out',
        text: `${group.category}: ${group.items.map((i) => `${i.name} [${i.tag}]`).join(', ')}`,
      }));
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'projects') {
      const out: ShellLine[] = profile.projects.map((p) => ({
        kind: 'out',
        text: `• ${p.name} — ${p.tagline} (${p.liveUrl ?? p.repoUrl})`,
      }));
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'achievements' || lower === 'milestones') {
      const out: ShellLine[] = profile.achievements.map((a) => ({
        kind: 'out',
        text: `[${a.date || '—'}] ${a.title}`,
      }));
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'neofetch') {
      const asciiLines: ShellLine[] = AKSHIT_ASCII.map((l) => ({
        kind: 'accent',
        text: l,
      }));
      const infoLines: ShellLine[] = profile.specs
        .slice(0, 4)
        .map(([k, v]) => ({ kind: 'out', text: `${k}: ${v}` }));
      appendOutput(trimmed, [...asciiLines, ...infoLines]);
      return;
    }

    if (base === 'theme') {
      const validThemes: ThemeId[] = ['cyber-zen', 'matrix', 'breach'];
      if (arg && !validThemes.includes(arg as ThemeId)) {
        appendOutput(trimmed, [
          { kind: 'error', text: `Unknown theme "${arg}". Use: cyber-zen, matrix, breach.` },
        ]);
        return;
      }
      const nextId = onSwitchTheme(arg ? (arg as ThemeId) : undefined);
      appendOutput(trimmed, [{ kind: 'accent', text: `Active theme set to: ${nextId}` }]);
      return;
    }

    if (base === 'open') {
      if (!arg) {
        appendOutput(trimmed, [
          { kind: 'error', text: 'Usage: open <github|linkedin|leetcode|email|dropthing|ip-map>' },
        ]);
        return;
      }
      const resolved = resolveOpenTarget(arg);
      if (!resolved) {
        appendOutput(trimmed, [{ kind: 'error', text: `Unknown target: ${arg}` }]);
        return;
      }
      if (resolved.kind === 'email') {
        void safeOpenEmail(resolved.value);
      } else {
        void safeOpenUrl(resolved.value);
      }
      appendOutput(trimmed, [
        { kind: 'accent', text: `Opening ${resolved.label}: ${resolved.value}` },
      ]);
      return;
    }

    if (lower === 'sudo hire akshit') {
      appendOutput(trimmed, [
        { kind: 'accent', text: '[ROOT ACCESS GRANTED]' },
        { kind: 'out', text: `Email:    ${profile.links.email}` },
        { kind: 'out', text: `LinkedIn: ${profile.links.linkedin}` },
      ]);
      return;
    }

    appendOutput(trimmed, [
      { kind: 'error', text: `sh: command not found: ${trimmed} (type "help")` },
    ]);
  };

  useInput(
    (char, key) => {
      if (key.escape) {
        onExitShellMode();
        return;
      }

      if (key.ctrl && char === 'l') {
        setLines([]);
        return;
      }

      if (key.ctrl && char === 'u') {
        setInput('');
        return;
      }

      if (key.tab) {
        const lowerInput = input.toLowerCase();
        if (!lowerInput) return;
        const match = KNOWN_COMMANDS.find((c) => c.startsWith(lowerInput));
        if (match) setInput(match);
        return;
      }

      if (key.upArrow) {
        if (cmdHistory.length === 0) return;
        const nextIdx =
          historyIdx === -1 ? cmdHistory.length - 1 : Math.max(0, historyIdx - 1);
        setHistoryIdx(nextIdx);
        setInput(cmdHistory[nextIdx] ?? '');
        return;
      }

      if (key.downArrow) {
        if (cmdHistory.length === 0 || historyIdx === -1) return;
        if (historyIdx >= cmdHistory.length - 1) {
          setHistoryIdx(-1);
          setInput('');
          return;
        }
        const nextIdx = historyIdx + 1;
        setHistoryIdx(nextIdx);
        setInput(cmdHistory[nextIdx] ?? '');
        return;
      }

      if (key.return) {
        execute(input);
        setInput('');
        return;
      }

      if (key.backspace || key.delete) {
        setInput((prev) => prev.slice(0, -1));
        return;
      }

      if (!key.ctrl && !key.meta && char) {
        let buffer = input;
        for (const ch of char) {
          if (ch === '\r' || ch === '\n') {
            execute(buffer);
            buffer = '';
          } else if (ch === '\t') {
            const lower = buffer.toLowerCase();
            const match = lower ? KNOWN_COMMANDS.find((c) => c.startsWith(lower)) : undefined;
            if (match) buffer = match;
          } else if (ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127) {
            buffer += ch;
          }
        }
        setInput(buffer);
      }
    },
    { isActive: shellLocked }
  );

  const maxLines = Math.max(4, viewportHeight - 3);
  const visibleLines = lines.slice(-maxLines);

  const getLineColor = (kind: ShellLine['kind']): string => {
    switch (kind) {
      case 'cmd':
        return theme.accent;
      case 'accent':
        return theme.success;
      case 'error':
        return theme.danger;
      default:
        return theme.text;
    }
  };

  return (
    <Box flexDirection="column" flexGrow={1}>
      <Box justifyContent="space-between" gap={1}>
        <Box flexShrink={0}>
          <Text color={theme.primary} bold>
            MINI-SHELL
          </Text>
        </Box>
        <Text color={theme.muted} wrap="truncate-end">
          {shellLocked ? '[Esc] Nav Mode • [Tab] Complete' : '[Enter] or [/] to type'}
        </Text>
      </Box>

      <Box flexDirection="column" flexGrow={1} marginTop={viewportHeight < 14 ? 0 : 1}>
        {visibleLines.map((line, idx) => (
          <Text key={idx} color={getLineColor(line.kind)} wrap="truncate-end">
            {line.text}
          </Text>
        ))}
      </Box>

      <Box>
        <Text color={theme.success} bold>
          {profile.handle}@zen-folio:~$ 
        </Text>
        <Text color={theme.text}>{input}</Text>
        <Text color={shellLocked ? theme.primary : theme.muted}>
          {shellLocked ? '█' : '_'}
        </Text>
      </Box>
    </Box>
  );
};
