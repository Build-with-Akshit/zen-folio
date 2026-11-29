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
  const showDetails = viewportHeight >= profile.achievements.length * 2 + 3;
  if (showDetails) return false;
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
  const [shellLocked, setShellLocked] = useState(false);
  const [dims, setDims] = useState(() => getTerminalSize(stdout));

  const theme = getTheme(themeId);
  const tooSmall = dims.cols < MIN_COLS || dims.rows < MIN_ROWS;

  useEffect(() => {
    let cancelled = false;
    void fetchRemoteProfile(PROFILE).then((merged) => {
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

  const viewOwnsVerticalKeys =
    activeTab === 2 ||
    (activeTab === 1 && skillsNeedScroll(profile, viewportWidth, viewportHeight)) ||
    (activeTab === 3 && achievementsNeedScroll(profile, viewportHeight));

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

      if (key.tab || key.rightArrow) {
        setActiveTab((prev) => (prev + 1) % TABS.length);
        return;
      }

      if (key.leftArrow) {
        setActiveTab((prev) => (prev - 1 + TABS.length) % TABS.length);
        return;
      }

      if (!viewOwnsVerticalKeys) {
        if (key.downArrow || input === 'j') {
          setActiveTab((prev) => (prev + 1) % TABS.length);
          return;
        }
        if (key.upArrow || input === 'k') {
          setActiveTab((prev) => (prev - 1 + TABS.length) % TABS.length);
          return;
        }
      }

      if (input >= '1' && input <= '6') {
        setActiveTab(Number(input) - 1);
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

  const interactiveView = !booting && !tooSmall && !shellLocked;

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
              isActive={interactiveView}
            />
          )}
          {activeTab === 2 && (
            <ProjectsView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              isActive={interactiveView}
            />
          )}
          {activeTab === 3 && (
            <AchievementsView
              profile={profile}
              theme={theme}
              viewportHeight={viewportHeight}
              isActive={interactiveView}
            />
          )}
          {activeTab === 4 && (
            <GitHubView
              profile={profile}
              theme={theme}
              viewportHeight={viewportHeight}
              isActive={interactiveView}
            />
          )}
          {activeTab === 5 && (
            <ShellView
              profile={profile}
              theme={theme}
              viewportHeight={viewportHeight}
              shellLocked={shellLocked}
              onSwitchTheme={switchTheme}
              onExitShellMode={() => setShellLocked(false)}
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
