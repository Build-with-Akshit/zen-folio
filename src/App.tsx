import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Text, useApp, useInput, useStdout } from 'ink';
import { AchievementsView } from './components/AchievementsView.js';
import { BootScreen, type RemoteSyncStatus } from './components/BootScreen.js';
import { OverviewView } from './components/overview/OverviewView.js';
import { ProjectsView } from './components/ProjectsView.js';
import { ShellView } from './components/ShellView.js';
import { SkillsView } from './components/SkillsView.js';
import { PROFILE } from './data/profile.js';
import { getBundledGitHubSnapshot } from './data/snapshot.js';
import type { MouseStdinController } from './mouseInput.js';
import { fetchRemoteGitHubStats, fetchRemoteProfile } from './remote.js';
import { getNextThemeId, getTheme } from './themes.js';
import type {
  GitHubStatsSnapshot,
  ProfileData,
  RemoteDataSource,
  ThemeId,
} from './types.js';

const MIN_COLS = 80;
const MIN_ROWS = 22;

const TABS = [
  { id: 'home', num: '[1]', name: 'Home' },
  { id: 'skills', num: '[2]', name: 'Skills' },
  { id: 'projects', num: '[3]', name: 'Projects' },
  { id: 'achievements', num: '[4]', name: 'Milestones' },
  { id: 'shell', num: '[5]', name: 'Shell' },
] as const;

const STATS_CACHE_TTL_MS = 5 * 60 * 1000;
const statsSessionCache = new Map<
  string,
  { stats: GitHubStatsSnapshot; source: RemoteDataSource; cachedAt: number }
>();

type FocusArea = 'nav' | 'content';

type StatsFetchState =
  | { status: 'loading'; data: null; source: undefined; isSnapshot: false }
  | {
      status: 'ready';
      data: GitHubStatsSnapshot;
      source?: RemoteDataSource;
      isSnapshot: boolean;
    }
  | { status: 'unavailable'; data: null; source: undefined; isSnapshot: false };

interface AppProps {
  initialTheme?: ThemeId;
  skipBoot?: boolean;
  noAnim?: boolean;
  noMouse?: boolean;
  noGlow?: boolean;
  mouseController?: MouseStdinController;
}

function getTerminalSize(stdout: NodeJS.WriteStream): { cols: number; rows: number } {
  return {
    cols: stdout.columns || MIN_COLS,
    rows: stdout.rows || 24,
  };
}

export const App: React.FC<AppProps> = ({
  initialTheme = 'cyber-zen',
  skipBoot = false,
  noAnim = false,
  noMouse = false,
  noGlow = false,
  mouseController,
}) => {
  const { exit } = useApp();
  const { stdout } = useStdout();

  const [booting, setBooting] = useState(!skipBoot);
  const [profile, setProfile] = useState<ProfileData>(PROFILE);
  const [remoteStatus, setRemoteStatus] = useState<RemoteSyncStatus>('syncing');
  const [statsState, setStatsState] = useState<StatsFetchState>({
    status: 'loading',
    data: null,
    source: undefined,
    isSnapshot: false,
  });
  const [statsRefreshTick, setStatsRefreshTick] = useState(0);
  const [overviewAnimDone, setOverviewAnimDone] = useState(noAnim);

  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [activeTab, setActiveTab] = useState(0);
  const [focusArea, setFocusArea] = useState<FocusArea>('nav');
  const [homeFocusPane, setHomeFocusPane] = useState<'heatmap' | 'repos'>('heatmap');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    () => PROFILE.projects[0]?.id ?? 'dropthing'
  );
  const [shellLocked, setShellLocked] = useState(false);
  const shellLockedRef = useRef(false);
  const [dims, setDims] = useState(() => getTerminalSize(stdout));

  const theme = getTheme(themeId);
  const tooSmall = dims.cols < MIN_COLS || dims.rows < MIN_ROWS;

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    void fetchRemoteProfile(
      PROFILE,
      undefined,
      6000,
      controller.signal,
      (upgrade) => {
        if (cancelled) return;
        setProfile(upgrade.data);
        setRemoteStatus(upgrade.source);
      }
    ).then((result) => {
      if (cancelled) return;
      if (result) {
        setProfile(result.data);
        setRemoteStatus(result.source);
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
    const username = profile.githubUsername;
    const forceRefresh = statsRefreshTick > 0;
    const cached = statsSessionCache.get(username);
    if (!forceRefresh && cached && Date.now() - cached.cachedAt < STATS_CACHE_TTL_MS) {
      setStatsState({
        status: 'ready',
        data: cached.stats,
        source: cached.source,
        isSnapshot: false,
      });
      return;
    }

    setStatsState({ status: 'loading', data: null, source: undefined, isSnapshot: false });
    const controller = new AbortController();
    let retryController: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const guard = setTimeout(() => controller.abort(), 8200);
    let cancelled = false;

    const applyLiveStats = (data: GitHubStatsSnapshot, source: RemoteDataSource) => {
      if (cancelled) return;
      statsSessionCache.set(username, {
        stats: data,
        source,
        cachedAt: Date.now(),
      });
      setStatsState({
        status: 'ready',
        data,
        source,
        isSnapshot: false,
      });
    };

    void fetchRemoteGitHubStats(username, undefined, 7500, controller.signal, (upgrade) => {
      applyLiveStats(upgrade.data, upgrade.source);
    })
      .then((result) => {
        if (cancelled) return;
        if (result) {
          applyLiveStats(result.data, result.source);
          return;
        }

        const snapshot = getBundledGitHubSnapshot(username);
        if (snapshot) {
          setStatsState({
            status: 'ready',
            data: snapshot,
            source: undefined,
            isSnapshot: true,
          });
        } else {
          setStatsState({
            status: 'unavailable',
            data: null,
            source: undefined,
            isSnapshot: false,
          });
        }

        // Single quiet retry 3s after initial failure; manual [r] remains explicit afterwards.
        if (statsRefreshTick === 0) {
          retryTimer = setTimeout(() => {
            if (cancelled) return;
            retryController = new AbortController();
            void fetchRemoteGitHubStats(
              username,
              undefined,
              7500,
              retryController.signal,
              (upgrade) => {
                applyLiveStats(upgrade.data, upgrade.source);
              }
            ).then((retryResult) => {
              if (cancelled || !retryResult) return;
              applyLiveStats(retryResult.data, retryResult.source);
            });
          }, 3000);
        }
      })
      .finally(() => clearTimeout(guard));

    return () => {
      cancelled = true;
      clearTimeout(guard);
      if (retryTimer) clearTimeout(retryTimer);
      controller.abort();
      retryController?.abort();
    };
  }, [profile.githubUsername, statsRefreshTick]);

  const refreshStats = useCallback(() => {
    setStatsRefreshTick((n) => n + 1);
  }, []);

  const markOverviewAnimDone = useCallback(() => {
    setOverviewAnimDone(true);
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

  const verticalPad = dims.rows >= 28 && (activeTab === 2 || activeTab === 4) ? 1 : 0;
  const viewportWidth = dims.cols - 28;
  const viewportHeight = dims.rows - 10 - verticalPad * 2;

  const currentTabFocusable =
    activeTab === 0 || activeTab === 1 || activeTab === 2 || activeTab === 3;
  const shellMouseActive =
    !tooSmall && !booting && !noMouse && activeTab === 4 && shellLocked;

  useEffect(() => {
    mouseController?.setReportingEnabled(shellMouseActive);
  }, [mouseController, shellMouseActive]);

  useEffect(() => {
    return () => {
      mouseController?.setReportingEnabled(false);
    };
  }, [mouseController]);

  const selectTab = (nextTab: number) => {
    setActiveTab(nextTab);
    setFocusArea('nav');
  };

  const jumpToProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setActiveTab(2);
    setFocusArea('content');
  };

  useInput(
    (input, key) => {
      if (!tooSmall && shellLockedRef.current) {
        return;
      }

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
        shellLockedRef.current = true;
        setActiveTab(4);
        setFocusArea('content');
        setShellLocked(true);
        return;
      }

      if (focusArea === 'content') {
        if (key.escape) {
          setFocusArea('nav');
          return;
        }
        // Overview (activeTab 0) owns ← (heatmap cursor / boundary exit) and Tab (heatmap <-> repos).
        if (activeTab !== 0) {
          if (key.leftArrow) {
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
        }
        if (activeTab !== 1 && input >= '1' && input <= '5') {
          selectTab(Number(input) - 1);
        }
        return;
      }

      if (key.return || key.rightArrow || (input === 'l' && activeTab !== 0)) {
        if (activeTab === 4) {
          shellLockedRef.current = true;
          setFocusArea('content');
          setShellLocked(true);
          return;
        }
        if (currentTabFocusable) {
          if (activeTab === 0) setHomeFocusPane('heatmap');
          setFocusArea('content');
          return;
        }
      }

      if (key.tab && key.shift) {
        if (activeTab === 0) {
          setHomeFocusPane('repos');
          setFocusArea('content');
        } else if (currentTabFocusable) {
          setFocusArea('content');
        }
        return;
      }

      if (key.tab) {
        if (activeTab === 0) {
          setHomeFocusPane('heatmap');
          setFocusArea('content');
        } else if (currentTabFocusable) {
          setFocusArea('content');
        }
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

      if (input >= '1' && input <= '5') {
        selectTab(Number(input) - 1);
      }
    },
    { isActive: tooSmall || !booting }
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
        remoteUpdatedAt={profile.updatedAt}
        onComplete={() => setBooting(false)}
      />
    );
  }

  const contentFocused = !booting && !tooSmall && !shellLocked && focusArea === 'content';
  const homeTabActive = !booting && !tooSmall && !shellLocked && activeTab === 0;

  const modeBadge = shellLocked
    ? 'MODE: SHELL'
    : focusArea === 'content'
      ? activeTab === 0
        ? 'MODE: HOME'
        : activeTab === 1
          ? 'MODE: SKILLS'
          : activeTab === 2
            ? 'MODE: PROJECTS'
            : activeTab === 3
              ? 'MODE: MILESTONES'
              : 'MODE: FOCUS'
      : 'MODE: NAV';

  const shortcutHint = shellLocked
    ? '[Esc] Nav Mode • [Tab] Complete • [Ctrl+C] Quit'
    : focusArea === 'content'
      ? activeTab === 0
        ? '[←↓↑→] Cursor • [Tab] Panel • [Enter] Proj • [g/l/c/m] Links • [r] Sync • [Esc] Nav'
        : activeTab === 1
          ? '[↑↓] Pick • [1-3/Enter] Project • [Esc/←] Nav • [q] Quit'
          : activeTab === 2
            ? '[↑↓] Pick • [Enter/o] Repo • [l] Live • [Esc/←] Back'
            : activeTab === 3
              ? '[Esc/←] Nav • [Tab] Switch Tab • [t] Theme • [q] Quit'
              : '[↑↓/jk] Scroll • [Esc/←] Back to Nav • [t] Theme • [q] Quit'
      : '[↑↓/1-5] Nav • [Enter/→] Open • [t] Theme • [/] Shell • [q] Quit';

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
            ❯_ shell://zen-folio/akshit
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
            if (isActive) {
              return (
                <Text
                  key={tab.id}
                  backgroundColor={theme.navBg}
                  color={theme.navActive}
                  bold
                >
                  {`❯ ${tab.num} ${tab.name}`.padEnd(17)}
                </Text>
              );
            }
            return (
              <Text key={tab.id}>
                <Text color="#6C7086">{`  ${tab.num} `}</Text>
                <Text color="#CDD6F4">{tab.name}</Text>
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
            <OverviewView
              profile={profile}
              theme={theme}
              cols={dims.cols}
              rows={dims.rows}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              remoteStatus={remoteStatus}
              githubStats={statsState.data}
              statsStatus={statsState.status}
              statsSource={statsState.source}
              statsIsSnapshot={statsState.isSnapshot}
              isTabActive={homeTabActive}
              isFocused={contentFocused}
              focusPane={homeFocusPane}
              onChangeFocusPane={setHomeFocusPane}
              noAnim={noAnim}
              noGlow={noGlow}
              animAlreadyPlayed={overviewAnimDone}
              onAnimComplete={markOverviewAnimDone}
              onExitFocus={() => setFocusArea('nav')}
              onRefreshStats={refreshStats}
              onJumpToProject={jumpToProject}
            />
          )}
          {activeTab === 1 && (
            <SkillsView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              isActive={contentFocused}
              onJumpToProject={jumpToProject}
            />
          )}
          {activeTab === 2 && (
            <ProjectsView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              isFocused={contentFocused}
              selectedProjectId={selectedProjectId}
              onSelectProjectId={setSelectedProjectId}
            />
          )}
          {activeTab === 3 && (
            <AchievementsView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              isActive={contentFocused}
            />
          )}
          {activeTab === 4 && (
            <ShellView
              profile={profile}
              theme={theme}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              shellLocked={shellLocked}
              subscribeWheel={mouseController?.subscribeWheel}
              onSwitchTheme={switchTheme}
              onExitShellMode={() => {
                shellLockedRef.current = false;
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
