import React, { useEffect, useState } from 'react';
import { Box, Text, useApp, useInput, useStdout } from 'ink';
import { getNextThemeId, getTheme } from './themes.js';
import type { Theme, ThemeId } from './types.js';

const MIN_COLS = 80;
const MIN_ROWS = 22;

const TABS = [
  {
    id: 'home',
    label: '[1] Home',
    title: 'SYSTEM INFO // HOME',
    summary: 'Neofetch profile, specs, and identity overview.',
  },
  {
    id: 'skills',
    label: '[2] Skills',
    title: 'SYSTEM CAPABILITIES // LOADED MODULES',
    summary: 'Kernel-style capability matrix without arbitrary percentages.',
  },
  {
    id: 'projects',
    label: '[3] Projects',
    title: 'PROJECTS // MASTER-DETAIL EXPLORER',
    summary: 'DropThing, GitHub Profile APIs, and IP Map Counter.',
  },
  {
    id: 'achievements',
    label: '[4] Milestones',
    title: 'MILESTONES // TIMELINE',
    summary: 'Verified competitions, certifications, and workshops.',
  },
  {
    id: 'github',
    label: '[5] GitHub',
    title: 'GITHUB // LIVE TELEMETRY',
    summary: 'Live profile and repository metrics for @Build-with-Akshit.',
  },
  {
    id: 'shell',
    label: '[6] Shell',
    title: 'INTERACTIVE MINI-SHELL',
    summary: 'Press [Enter] or [/] to enter shell input mode; [Esc] returns to navigation.',
  },
] as const;

type TabConfig = (typeof TABS)[number];

interface AppProps {
  initialTheme?: ThemeId;
  skipBoot?: boolean;
}

function getTerminalSize(stdout: NodeJS.WriteStream): { cols: number; rows: number } {
  return {
    cols: stdout.columns || MIN_COLS,
    rows: stdout.rows || 24,
  };
}

interface ViewportPlaceholderProps {
  tab: TabConfig;
  theme: Theme;
  shellLocked: boolean;
}

const ViewportPlaceholder: React.FC<ViewportPlaceholderProps> = ({
  tab,
  theme,
  shellLocked,
}) => {
  return (
    <Box flexDirection="column" gap={1}>
      <Text color={theme.primary} bold>
        {tab.title}
      </Text>
      <Text color={theme.text}>{tab.summary}</Text>

      {tab.id === 'home' && (
        <Box
          borderStyle="round"
          borderColor={theme.muted}
          paddingX={1}
          flexDirection="column"
        >
          <Text color={theme.success}>● delhi, in │ msit-cse │ tty: @zen-folio/akshit</Text>
          <Text color={theme.muted}>
            Shell UI ready. Content views will be wired in the next stage.
          </Text>
        </Box>
      )}

      {tab.id === 'shell' && (
        <Box
          borderStyle="single"
          borderColor={shellLocked ? theme.accent : theme.muted}
          paddingX={1}
          flexDirection="column"
        >
          <Text color={shellLocked ? theme.accent : theme.secondary} bold>
            {shellLocked ? 'Shell input lock active (global keys disabled)' : 'Navigation mode'}
          </Text>
          <Text color={theme.muted}>
            {shellLocked
              ? 'Press [Esc] to unlock global navigation shortcuts.'
              : 'Press [Enter] or [/] to test MODE: SHELL lock.'}
          </Text>
        </Box>
      )}
    </Box>
  );
};

export const App: React.FC<AppProps> = ({ initialTheme = 'cyber-zen' }) => {
  const { exit } = useApp();
  const { stdout } = useStdout();

  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [activeTab, setActiveTab] = useState(0);
  const [shellLocked, setShellLocked] = useState(false);
  const [dims, setDims] = useState(() => getTerminalSize(stdout));

  const theme = getTheme(themeId);
  const tooSmall = dims.cols < MIN_COLS || dims.rows < MIN_ROWS;

  useEffect(() => {
    const onResize = () => {
      // Clear stale characters left behind when shrinking the terminal width.
      stdout.write('\x1b[2J\x1b[H');
      setDims(getTerminalSize(stdout));
    };

    stdout.on('resize', onResize);
    return () => {
      stdout.off('resize', onResize);
    };
  }, [stdout]);

  useInput(
    (input, key) => {
      if (input === 'q' || (key.ctrl && input === 'c')) {
        exit();
        return;
      }

      if (tooSmall) {
        return;
      }

      if (input === 't') {
        setThemeId((prev) => getNextThemeId(prev));
        return;
      }

      if (input === '/') {
        setActiveTab(5);
        setShellLocked(true);
        return;
      }

      if (key.return && activeTab === 5) {
        setShellLocked(true);
        return;
      }

      if (key.tab && key.shift) {
        setActiveTab((prev) => (prev - 1 + TABS.length) % TABS.length);
        return;
      }

      if (key.tab || key.rightArrow || key.downArrow || input === 'j') {
        setActiveTab((prev) => (prev + 1) % TABS.length);
        return;
      }

      if (key.leftArrow || key.upArrow || input === 'k') {
        setActiveTab((prev) => (prev - 1 + TABS.length) % TABS.length);
        return;
      }

      if (input >= '1' && input <= '6') {
        setActiveTab(Number(input) - 1);
      }
    },
    { isActive: tooSmall || !shellLocked }
  );

  useInput(
    (_input, key) => {
      if (key.escape) {
        setShellLocked(false);
      }
    },
    { isActive: !tooSmall && shellLocked }
  );

  if (tooSmall) {
    return (
      <Box flexDirection="column" padding={1}>
        <Text color={theme.danger} bold>
          Terminal too small ({dims.cols}x{dims.rows})
        </Text>
        <Text color={theme.text}>
          Minimum required: {MIN_COLS}x{MIN_ROWS}
        </Text>
        <Text color={theme.muted}>Resize window or press [q] to quit.</Text>
      </Box>
    );
  }

  const currentTab = TABS[activeTab] ?? TABS[0];

  return (
    <Box flexDirection="column" height={dims.rows - 1} paddingX={1}>
      <Box
        flexShrink={0}
        borderStyle="double"
        borderColor={theme.border}
        paddingX={1}
        flexDirection="column"
      >
        <Box flexShrink={0} justifyContent="space-between">
          <Text color={theme.primary} bold>
            ◈ ZEN-FOLIO // AKSHIT
          </Text>
          <Text color={theme.accent} bold>
            THEME: {theme.name}
          </Text>
          <Text color={theme.success} bold>
            ● ONLINE
          </Text>
        </Box>
        <Box flexShrink={0}>
          <Text color={theme.muted} wrap="truncate-end">
            $ cat /dev/urandom | akshit --strip-friction &gt; working-tools
          </Text>
        </Box>
      </Box>

      <Box flexGrow={1} minHeight={10} flexDirection="row" gap={1}>
        <Box
          width={21}
          flexShrink={0}
          flexDirection="column"
          borderStyle="round"
          borderColor={theme.muted}
          paddingX={1}
        >
          <Text color={theme.secondary} bold>
            NAVIGATION
          </Text>
          <Text color={theme.muted}>{'─'.repeat(17)}</Text>
          {TABS.map((tab, idx) => {
            const isActive = idx === activeTab;
            return (
              <Text
                key={tab.id}
                color={isActive ? theme.primary : theme.text}
                bold={isActive}
              >
                {isActive ? '❯ ' : '  '}
                {tab.label}
              </Text>
            );
          })}
        </Box>

        <Box
          flexGrow={1}
          borderStyle="round"
          borderColor={shellLocked ? theme.accent : theme.border}
          paddingX={1}
          paddingY={1}
          flexDirection="column"
        >
          <ViewportPlaceholder tab={currentTab} theme={theme} shellLocked={shellLocked} />
        </Box>
      </Box>

      <Box
        flexShrink={0}
        borderStyle="single"
        borderColor={theme.muted}
        paddingX={1}
        flexDirection="column"
      >
        <Box flexShrink={0}>
          <Text color={theme.success}>● ONLINE</Text>
          <Text color={theme.muted} wrap="truncate-end">
            {' '}
            │ shell: zen-folio │ entropy: filtered │ zero noise.
          </Text>
        </Box>
        <Box flexShrink={0} justifyContent="space-between">
          <Text color={theme.muted} wrap="truncate-end">
            {shellLocked
              ? '[Esc] Exit Shell Mode • [Ctrl+C] Quit'
              : '[1-6/←→] Tabs • [t] Theme • [/] Shell • [q] Quit'}
          </Text>
          <Text color={shellLocked ? theme.accent : theme.secondary} bold>
            {shellLocked ? 'MODE: SHELL (Esc)' : 'MODE: NAV'}
          </Text>
        </Box>
      </Box>
    </Box>
  );
};
