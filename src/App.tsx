import React, { useEffect, useState } from 'react';
import { Box, Text, useApp, useInput, useStdout } from 'ink';
import { AchievementsView } from './components/AchievementsView.js';
import { BootScreen, type RemoteSyncStatus } from './components/BootScreen.js';
import { GitHubView } from './components/GitHubView.js';
import { HomeView } from './components/HomeView.js';
import { ProjectsView } from './components/ProjectsView.js';
import { ShellView } from './components/ShellView.js';
import { SkillsView } from './components/SkillsView.js';
import { PROFILE } from './data/profile.js';
import { fetchRemoteProfile } from './remote.js';
import { getNextThemeId, getTheme } from './themes.js';
import type { ProfileData, ThemeId } from './types.js';

const MIN_COLS = 80;
const MIN_ROWS = 22;

const TABS = [
  { id: 'home', label: '[1] Home' },
  { id: 'skills', label: '[2] Skills' },
  { id: 'projects', label: '[3] Projects' },
  { id: 'achievements', label: '[4] Milestones' },
  { id: 'github', label: '[5] GitHub' },
  { id: 'shell', label: '[6] Shell' },
] as const;

type FocusArea = 'nav' | 'content';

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

function skillsNeedScroll(
  profile: ProfileData,
  viewportWidth: number,
  viewportHeight: number
): boolean {
  if (viewportWidth >= 96 && viewportHeight >= 20) return false;
  const totalLines =
    profile.skills.reduce((sum, g) => sum + 1 + g.items.length, 0) +
    Math.max(0, profile.skills.length - 1);
  const windowSize = Math.max(4, viewportHeight - 2);
  return totalLines > windowSize;
}

function achievementsNeedScroll(profile: ProfileData, viewportHeight: number): boolean {
  const availableRows = Math.max(4, viewportHeight - 2);
  return profile.achievements.length > availableRows;
}

export const App: React.FC<AppProps> = ({
  initialTheme = 'cyber-zen',
  skipBoot = false,
}) => {
  const { exit } = useApp();
  const { stdout } = useStdout();

  const [booting, setBooting] = useState(!skipBoot);
  const [profile, setProfile] = useState<ProfileData>(PROFILE);
  const [remoteStatus, setRemoteStatus] = useState<RemoteSyncStatus>('syncing');
  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [activeTab, setActiveTab] = useState(0);
  const [focusArea, setFocusArea] = useState<FocusArea>('nav');
  const [shellLocked, setShellLocked] = useState(false);
  const [dims, setDims] = useState(() => getTerminalSize(stdout));

  const theme = getTheme(themeId);
  const tooSmall = dims.cols < MIN_COLS || dims.rows < MIN_ROWS;

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    void fetchRemoteProfile(PROFILE, undefined, 2000, controller.signal).then((merged) => {
      if (cancelled) return;
      if (merged) {
        setProfile(merged);
        setRemoteStatus('synced');
      } else {
        setRemoteStatus('bundled');
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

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

  const switchTheme = (target?: ThemeId): ThemeId => {
    const next = target ?? getNextThemeId(themeId);
    setThemeId(next);
    return next;
  };

  const verticalPad = dims.rows >= 28 ? 1 : 0;
  const viewportWidth = dims.cols - 28;
  const viewportHeight = dims.rows - 11 - verticalPad * 2;

  const currentTabFocusable =
    activeTab === 2 ||
    (activeTab === 1 && skillsNeedScroll(profile, viewportWidth, viewportHeight)) ||
    (activeTab === 3 && achievementsNeedScroll(profile, viewportHeight));

  const selectTab = (nextTab: number) => {
    setActiveTab(nextTab);
    setFocusArea('nav');
  };

  useInput(
    (input, key) => {
      if (input === 'q' || (key.ctrl && input === 'c')) {
        exit();
        return;
      }

      if (tooSmall || booting) {
        return;
      }

      if (input === 't') {
        switchTheme();
        return;
      }

      if (input === '/') {
        setActiveTab(5);
        setFocusArea('content');
        setShellLocked(true);
        return;
      }

      if (focusArea === 'content') {
        if (key.escape || key.leftArrow) {
          setFocusArea('nav');
          return;
        }
        if (key.tab && key.shift) {
          selectTab((activeTab - 1 + TABS.length) % TABS.length);
          return;
        }
        if (key.tab) {
          selectTab((activeTab + 1) % TABS.length);
          return;
        }
        if (input >= '1' && input <= '6') {
          selectTab(Number(input) - 1);
        }
        return;
      }

      if (key.return || key.rightArrow) {
        if (activeTab === 5) {
          setFocusArea('content');
          setShellLocked(true);
          return;
        }
        if (currentTabFocusable) {
          setFocusArea('content');
          return;
        }
      }

      if (key.tab && key.shift) {
        selectTab((activeTab - 1 + TABS.length) % TABS.length);
        return;
      }

      if (key.tab) {
        selectTab((activeTab + 1) % TABS.length);
        return;
      }

      if (key.downArrow || input === 'j') {
        selectTab((activeTab + 1) % TABS.length);
        return;
      }

      if (key.upArrow || input === 'k') {
        selectTab((activeTab - 1 + TABS.length) % TABS.length);
        return;
      }

      if (input >= '1' && input <= '6') {
        selectTab(Number(input) - 1);
      }
    },
    { isActive: tooSmall || (!booting && !shellLocked) }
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

  if (booting) {
    return (
      <BootScreen
        theme={theme}
        remoteStatus={remoteStatus}
        onComplete={() => setBooting(false)}
      />
    );
  }

  const contentFocused = !booting && !tooSmall && !shellLocked && focusArea === 'content';

  const modeBadge = shellLocked
    ? 'MODE: SHELL'
    : focusArea === 'content'
      ? activeTab === 2
        ? 'MODE: PROJECTS'
        : 'MODE: FOCUS'
      : 'MODE: NAV';

  const shortcutHint = shellLocked
    ? '[Esc] Nav Mode • [Tab] Complete • [Ctrl+C] Quit'
    : focusArea === 'content'
      ? activeTab === 2
        ? '[↑↓] Pick • [Enter] Repo • [Ctrl+Enter/l] Live • [Esc/←] Back'
        : '[↑↓/jk] Scroll • [Esc/←] Back to Nav • [t] Theme • [q] Quit'
      : '[↑↓/1-6] Tabs • [Enter/→] Open • [t] Theme • [/] Shell • [q] Quit';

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
            $ {profile.role}
          </Text>
        </Box>
      </Box>

      <Box flexGrow={1} minHeight={10} flexDirection="row" gap={1}>
        <Box
          width={21}
          flexShrink={0}
          flexDirection="column"
          borderStyle="round"
          borderColor={focusArea === 'nav' && !shellLocked ? theme.border : theme.muted}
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
          borderColor={
            shellLocked ? theme.accent : focusArea === 'content' ? theme.border : theme.muted
          }
          paddingX={1}
          paddingY={verticalPad}
          flexDirection="column"
        >
          {activeTab === 0 && (
            <HomeView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              remoteSynced={remoteStatus === 'synced'}
            />
          )}
          {activeTab === 1 && (
            <SkillsView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              isActive={contentFocused}
            />
          )}
          {activeTab === 2 && (
            <ProjectsView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              isFocused={contentFocused}
            />
          )}
          {activeTab === 3 && (
            <AchievementsView
              profile={profile}
              theme={theme}
              viewportHeight={viewportHeight}
              isActive={contentFocused}
            />
          )}
          {activeTab === 4 && (
            <GitHubView
              profile={profile}
              theme={theme}
              viewportHeight={viewportHeight}
              isActive={!booting && !tooSmall && !shellLocked && activeTab === 4}
            />
          )}
          {activeTab === 5 && (
            <ShellView
              profile={profile}
              theme={theme}
              viewportHeight={viewportHeight}
              shellLocked={shellLocked}
              onSwitchTheme={switchTheme}
              onExitShellMode={() => {
                setShellLocked(false);
                setFocusArea('nav');
              }}
            />
          )}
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
        <Box flexShrink={0} justifyContent="space-between" gap={1}>
          <Text color={theme.muted} wrap="truncate-end">
            {shortcutHint}
          </Text>
          <Box flexShrink={0}>
            <Text color={shellLocked || focusArea === 'content' ? theme.accent : theme.secondary} bold>
              {modeBadge}
            </Text>
          </Box>
        </Box>
      </Box>
    </Box>
  );
};
