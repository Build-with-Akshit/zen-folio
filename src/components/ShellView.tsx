import process from 'node:process';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useInput, useStdout } from 'ink';
import { AKSHIT_ASCII, buildBannerRows, supportsTruecolor } from '../banner.js';
import type { WheelListener } from '../mouseInput.js';
import { getRemoteDiagnostics, safeOpenEmail, safeOpenUrl, sanitizeText } from '../remote.js';
import { displayWidth, wrapTextLines } from '../textWrap.js';
import { sortAchievementsByDateDesc } from '../time.js';
import type {
  EndpointDiag,
  HostAttemptDiag,
  ProfileData,
  Theme,
  ThemeId,
} from '../types.js';

interface ShellEntry {
  kind: 'cmd' | 'heading' | 'banner' | 'kv' | 'out' | 'accent' | 'error';
  text: string;
  label?: string;
}

interface RenderedRow {
  kind: ShellEntry['kind'];
  label?: string;
  text: string;
}

interface ShellViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportWidth: number;
  viewportHeight: number;
  shellLocked: boolean;
  subscribeWheel?: (listener: WheelListener) => () => void;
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
  'diag',
  'theme',
  'sudo hire akshit',
  'clear',
  'exit',
];

const HELP_ROWS: ReadonlyArray<readonly [string, string]> = [
  ['whoami', 'Developer identity & live role'],
  ['links', 'GitHub, LinkedIn, Email & LeetCode'],
  ['skills', 'Shipped tech stack by category'],
  ['projects', 'Built projects & live URLs'],
  ['achievements', 'Milestones sorted newest-first'],
  ['open <target>', 'github | linkedin | leetcode | email | dropthing | ip-map'],
  ['neofetch', 'System banner & specs'],
  ['diag', 'CDN host status, latency & source'],
  ['theme [name]', 'Switch theme (cyber-zen | matrix | breach)'],
  ['sudo hire akshit', 'Direct contact card'],
  ['clear / exit', 'Clear screen (Ctrl+L) or return to nav'],
];

function formatHostAttempt(attempt: HostAttemptDiag): string {
  const msPart = typeof attempt.ms === 'number' ? ` (${attempt.ms}ms)` : '';
  const httpPart =
    attempt.status === 'http-error' && typeof attempt.httpStatus === 'number'
      ? ` ${attempt.httpStatus}`
      : '';
  return `${attempt.status}${httpPart}${msPart}`;
}

function formatEndpointDiag(name: string, diag: EndpointDiag | null): ShellEntry[] {
  if (!diag) {
    return [{ kind: 'kv', label: `  ${name.padEnd(18)} `, text: 'not checked yet' }];
  }
  const updated = diag.updatedAt ? ` · updated ${diag.updatedAt}` : '';
  return [
    {
      kind: 'kv',
      label: `  ${name.padEnd(18)} `,
      text: `source: ${diag.chosen}${updated}`,
    },
    {
      kind: 'kv',
      label: '    raw              ',
      text: formatHostAttempt(diag.raw),
    },
    {
      kind: 'kv',
      label: '    mirror           ',
      text: formatHostAttempt(diag.mirror),
    },
  ];
}

function wrapShellEntries(entries: readonly ShellEntry[], width: number): RenderedRow[] {
  const safeWidth = Math.max(24, width);
  const rows: RenderedRow[] = [];

  for (const entry of entries) {
    if (entry.kind === 'banner') {
      // Preserve leading and internal spacing for preformatted ASCII art.
      rows.push({ kind: 'banner', label: entry.label, text: entry.text });
      continue;
    }

    if (entry.kind === 'kv' && entry.label) {
      const labelW = displayWidth(entry.label);
      if (labelW + 14 <= safeWidth) {
        const valueWidth = safeWidth - labelW;
        const wrapped = wrapTextLines(entry.text, valueWidth, valueWidth);
        const indent = ' '.repeat(labelW);
        wrapped.forEach((line, idx) => {
          rows.push({
            kind: 'kv',
            label: idx === 0 ? entry.label : indent,
            text: line,
          });
        });
        continue;
      }
      // Narrow terminal fallback: print label on its own line, then wrapped value indented.
      rows.push({ kind: 'kv', label: entry.label.trimEnd(), text: '' });
      for (const line of wrapTextLines(entry.text, Math.max(12, safeWidth - 4), Math.max(12, safeWidth - 4))) {
        rows.push({ kind: 'out', text: `  ${line}` });
      }
      continue;
    }

    const wrapped = wrapTextLines(entry.text, safeWidth, safeWidth);
    for (const line of wrapped) {
      rows.push({ kind: entry.kind, text: line });
    }
  }

  return rows;
}

const WHEEL_SCROLL_LINES = 3;

export const ShellView: React.FC<ShellViewProps> = ({
  profile,
  theme,
  viewportWidth,
  viewportHeight,
  shellLocked,
  subscribeWheel,
  onSwitchTheme,
  onExitShellMode,
}) => {
  const { stdout } = useStdout();
  const [input, setInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [scrollFromBottom, setScrollFromBottom] = useState(0);
  const maxScrollRef = useRef(0);
  const [entries, setEntries] = useState<ShellEntry[]>([
    {
      kind: 'accent',
      text: 'zen-folio mini-shell. Type "help" for commands, [Tab] to complete, [Esc] to return.',
    },
  ]);

  const neofetchBannerRows = useMemo(
    () =>
      buildBannerRows({
        theme,
        tier: 'standard',
        truecolor: supportsTruecolor(stdout),
        noColor: Boolean(process.env.NO_COLOR),
        noGlow: true,
      }),
    [theme, stdout]
  );

  const sortedAchievements = useMemo(
    () => sortAchievementsByDateDesc(profile.achievements),
    [profile.achievements]
  );

  const safeLinkedInDisplay = 'linkedin.com/in/… (run "open linkedin")';

  const appendOutput = (cmd: string, newEntries: ShellEntry[]) => {
    const added: ShellEntry[] = [{ kind: 'cmd', text: `$ ${cmd}` }, ...newEntries];
    setEntries((prev) => [...prev, ...added].slice(-120));
    setScrollFromBottom((prev) => {
      if (prev === 0) return 0;
      return prev + wrapShellEntries(added, Math.max(24, viewportWidth - 1)).length;
    });
  };

  const resolveOpenTarget = (
    target: string
  ): { label: string; kind: 'url' | 'email'; value: string; displayValue: string } | null => {
    switch (target) {
      case 'github':
        return {
          label: 'GitHub',
          kind: 'url',
          value: profile.links.github,
          displayValue: profile.links.github,
        };
      case 'linkedin':
        return {
          label: 'LinkedIn',
          kind: 'url',
          value: profile.links.linkedin,
          displayValue: 'linkedin.com/in/…',
        };
      case 'leetcode':
        return profile.links.leetcode
          ? {
              label: 'LeetCode',
              kind: 'url',
              value: profile.links.leetcode,
              displayValue: profile.links.leetcode,
            }
          : null;
      case 'email':
        return {
          label: 'Email client',
          kind: 'email',
          value: profile.links.email,
          displayValue: profile.links.email,
        };
      case 'ip-map':
      case 'ip-map-counter': {
        const proj = profile.projects.find((p) => p.id === 'ip-map-counter');
        const url = proj ? (proj.liveUrl ?? proj.repoUrl) : '';
        return proj ? { label: proj.name, kind: 'url', value: url, displayValue: url } : null;
      }
      case 'profile-apis': {
        const proj = profile.projects.find((p) => p.id === 'profile-apis');
        const url = proj ? (proj.liveUrl ?? proj.repoUrl) : '';
        return proj ? { label: proj.name, kind: 'url', value: url, displayValue: url } : null;
      }
      case 'dropthing': {
        const proj = profile.projects.find((p) => p.id === 'dropthing');
        const url = proj ? (proj.liveUrl ?? proj.repoUrl) : '';
        return proj ? { label: proj.name, kind: 'url', value: url, displayValue: url } : null;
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
      setEntries([]);
      setScrollFromBottom(0);
      return;
    }

    if (lower === 'exit') {
      onExitShellMode();
      return;
    }

    if (lower === 'help') {
      appendOutput(trimmed, [
        { kind: 'heading', text: 'COMMANDS' },
        ...HELP_ROWS.map(([cmdName, desc]) => ({
          kind: 'kv' as const,
          label: `  ${cmdName.padEnd(18)} `,
          text: desc,
        })),
      ]);
      return;
    }

    if (lower === 'diag') {
      const diag = getRemoteDiagnostics();
      appendOutput(trimmed, [
        { kind: 'heading', text: 'NETWORK DIAGNOSTICS' },
        ...formatEndpointDiag('portfolio.json', diag.profile),
        ...formatEndpointDiag('github-stats.json', diag.stats),
      ]);
      return;
    }

    if (lower === 'whoami') {
      appendOutput(trimmed, [
        { kind: 'heading', text: `${sanitizeText(profile.name)} — ${sanitizeText(profile.college)}` },
        { kind: 'out', text: sanitizeText(profile.role) },
        { kind: 'out', text: sanitizeText(profile.status) },
      ]);
      return;
    }

    if (lower === 'links') {
      const out: ShellEntry[] = [
        { kind: 'heading', text: 'LINKS' },
        { kind: 'kv', label: '  GitHub     ', text: profile.links.github },
        { kind: 'kv', label: '  LinkedIn   ', text: safeLinkedInDisplay },
        { kind: 'kv', label: '  Email      ', text: profile.links.email },
      ];
      if (profile.links.leetcode) {
        out.push({ kind: 'kv', label: '  LeetCode   ', text: profile.links.leetcode });
      }
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'skills') {
      const out: ShellEntry[] = [
        { kind: 'heading', text: 'SKILLS  ·  legend: all listed modules are [SHIPPED] in production' },
        ...profile.skills.map((group) => ({
          kind: 'kv' as const,
          label: `  ${sanitizeText(group.category).padEnd(20)} `,
          text: group.items.map((i) => sanitizeText(i.name)).join(', '),
        })),
      ];
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'projects') {
      const out: ShellEntry[] = [
        { kind: 'heading', text: 'PROJECTS' },
        ...profile.projects.map((p) => ({
          kind: 'kv' as const,
          label: `  • ${sanitizeText(p.name)} `,
          text: `— ${sanitizeText(p.tagline)} (${p.liveUrl ?? p.repoUrl})`,
        })),
      ];
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'achievements' || lower === 'milestones') {
      const out: ShellEntry[] = [
        { kind: 'heading', text: `ACHIEVEMENTS (${sortedAchievements.length}, newest first)` },
        ...sortedAchievements.map((a) => ({
          kind: 'kv' as const,
          label: `  [${sanitizeText(a.date) || '—'}] `,
          text: sanitizeText(a.title),
        })),
      ];
      appendOutput(trimmed, out);
      return;
    }

    if (lower === 'neofetch') {
      const bannerEntries: ShellEntry[] =
        viewportWidth >= 46
          ? AKSHIT_ASCII.map((l, rowIdx) => ({
              kind: 'banner',
              label: String(rowIdx),
              text: l,
            }))
          : [{ kind: 'heading', text: `${profile.name.toUpperCase()} (@${profile.githubUsername})` }];
      const infoEntries: ShellEntry[] = profile.specs.slice(0, 4).map(([k, v]) => ({
        kind: 'kv',
        label: `  ${sanitizeText(k).padEnd(10)} `,
        text: sanitizeText(v),
      }));
      appendOutput(trimmed, [...bannerEntries, ...infoEntries]);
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
        { kind: 'accent', text: `Opening ${resolved.label}: ${resolved.displayValue}` },
      ]);
      return;
    }

    if (lower === 'sudo hire akshit') {
      appendOutput(trimmed, [
        { kind: 'heading', text: '[ROOT ACCESS GRANTED]' },
        { kind: 'kv', label: '  Email      ', text: profile.links.email },
        { kind: 'kv', label: '  LinkedIn   ', text: safeLinkedInDisplay },
      ]);
      return;
    }

    appendOutput(trimmed, [
      { kind: 'error', text: `sh: command not found: ${trimmed} (type "help")` },
    ]);
  };

  const contentWidth = Math.max(24, viewportWidth - 1);
  const wrappedRows = useMemo(
    () => wrapShellEntries(entries, contentWidth),
    [entries, contentWidth]
  );
  const topGap = viewportHeight < 14 ? 0 : 1;
  const maxLines = Math.max(4, viewportHeight - 2 - topGap);
  const maxScroll = Math.max(0, wrappedRows.length - maxLines);
  maxScrollRef.current = maxScroll;
  const safeScroll = Math.min(scrollFromBottom, maxScroll);

  useEffect(() => {
    if (!shellLocked || !subscribeWheel) return;
    return subscribeWheel((event) => {
      setScrollFromBottom((prev) => {
        const limit = maxScrollRef.current;
        if (limit === 0) return 0;
        const clamped = Math.min(prev, limit);
        return event.direction === 'up'
          ? Math.min(limit, clamped + WHEEL_SCROLL_LINES)
          : Math.max(0, clamped - WHEEL_SCROLL_LINES);
      });
    });
  }, [shellLocked, subscribeWheel]);

  useInput(
    (char, key) => {
      if (key.escape) {
        onExitShellMode();
        return;
      }

      if (key.ctrl && char === 'l') {
        setEntries([]);
        setScrollFromBottom(0);
        return;
      }

      if (key.ctrl && char === 'u') {
        setInput('');
        setScrollFromBottom(0);
        return;
      }

      if (key.pageUp) {
        setScrollFromBottom((prev) => Math.min(maxScroll, prev + Math.max(1, maxLines - 2)));
        return;
      }

      if (key.pageDown) {
        setScrollFromBottom((prev) => Math.max(0, prev - Math.max(1, maxLines - 2)));
        return;
      }

      if (key.tab) {
        const lowerInput = input.toLowerCase();
        if (!lowerInput) return;
        const match = KNOWN_COMMANDS.find((c) => c.startsWith(lowerInput));
        if (match) setInput(match);
        setScrollFromBottom(0);
        return;
      }

      if (key.upArrow) {
        if (cmdHistory.length === 0) return;
        const nextIdx =
          historyIdx === -1 ? cmdHistory.length - 1 : Math.max(0, historyIdx - 1);
        setHistoryIdx(nextIdx);
        setInput(cmdHistory[nextIdx] ?? '');
        setScrollFromBottom(0);
        return;
      }

      if (key.downArrow) {
        if (cmdHistory.length === 0 || historyIdx === -1) return;
        if (historyIdx >= cmdHistory.length - 1) {
          setHistoryIdx(-1);
          setInput('');
          setScrollFromBottom(0);
          return;
        }
        const nextIdx = historyIdx + 1;
        setHistoryIdx(nextIdx);
        setInput(cmdHistory[nextIdx] ?? '');
        setScrollFromBottom(0);
        return;
      }

      if (key.return) {
        setScrollFromBottom(0);
        execute(input);
        setInput('');
        return;
      }

      if (key.backspace || key.delete) {
        setInput((prev) => prev.slice(0, -1));
        setScrollFromBottom(0);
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
        setScrollFromBottom(0);
      }
    },
    { isActive: shellLocked }
  );

  const endIdx = wrappedRows.length - safeScroll;
  const startIdx = Math.max(0, endIdx - maxLines);
  const visibleRows = wrappedRows.slice(startIdx, endIdx);

  return (
    <Box flexDirection="column" flexGrow={1}>
      <Box justifyContent="space-between" gap={1}>
        <Box flexShrink={0}>
          <Text color={theme.primary} bold>
            MINI-SHELL
          </Text>
          {maxScroll > 0 && (
            <Text color={safeScroll > 0 ? theme.accent : theme.muted} bold={safeScroll > 0}>
              {safeScroll > 0
                ? `  ▲ ${safeScroll} ${safeScroll === 1 ? 'line' : 'lines'} above`
                : '  [Wheel / PgUp] scroll'}
            </Text>
          )}
        </Box>
        <Text color={theme.muted} wrap="truncate-end">
          {shellLocked ? '[Esc] Nav Mode • [Tab] Complete' : '[Enter] or [/] to type'}
        </Text>
      </Box>

      <Box flexDirection="column" marginTop={topGap}>
        {visibleRows.map((row, idx) => {
          if (row.kind === 'cmd') {
            return (
              <Text key={idx} color={theme.primary} bold>
                {row.text}
              </Text>
            );
          }
          if (row.kind === 'heading') {
            return (
              <Text key={idx} color={theme.accent} bold>
                {row.text}
              </Text>
            );
          }
          if (row.kind === 'banner') {
            const spans = neofetchBannerRows[Number(row.label ?? -1)];
            if (spans && spans.length > 0) {
              return (
                <Text key={idx}>
                  {spans.map((span, spanIdx) => (
                    <Text key={spanIdx} color={span.fg} bold={Boolean(span.bold)}>
                      {span.text}
                    </Text>
                  ))}
                </Text>
              );
            }
            return (
              <Text key={idx} color={theme.primary} bold>
                {row.text}
              </Text>
            );
          }
          if (row.kind === 'kv') {
            return (
              <Text key={idx}>
                <Text color={theme.secondary} bold>
                  {row.label}
                </Text>
                <Text color={theme.text} dimColor>
                  {row.text}
                </Text>
              </Text>
            );
          }
          if (row.kind === 'accent') {
            return (
              <Text key={idx} color={theme.success}>
                {row.text}
              </Text>
            );
          }
          if (row.kind === 'error') {
            return (
              <Text key={idx} color={theme.danger} bold>
                {row.text}
              </Text>
            );
          }
          return (
            <Text key={idx} color={theme.text} dimColor>
              {row.text}
            </Text>
          );
        })}
      </Box>

      <Box>
        <Text color={theme.success} bold>
          {profile.handle}@zen-folio:~${' '}
        </Text>
        <Text color={theme.text}>{input}</Text>
        <Text color={shellLocked ? theme.primary : theme.muted}>
          {shellLocked ? '█' : '_'}
        </Text>
      </Box>
    </Box>
  );
};
