import process from 'node:process';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { computeActivityGlowFactor, selectBannerTier } from '../../banner.js';
import { safeOpenEmail, safeOpenUrl } from '../../remote.js';
import { formatCalendarDayLabel } from '../../time.js';
import type {
  GitHubStatsSnapshot,
  ProfileData,
  RemoteDataSource,
  Theme,
} from '../../types.js';
import { getVisitorInfo } from '../../visitor.js';
import type { RemoteSyncStatus } from '../BootScreen.js';
import { FeaturedWork } from './FeaturedWork.js';
import { Heatmap } from './Heatmap.js';
import { IdentityPanel } from './IdentityPanel.js';
import { getOverviewLayout, matchProjectForRepo } from './layout.js';
import { RepoIndex } from './RepoIndex.js';
import { StatusLine } from './StatusLine.js';

type OverviewFocusPane = 'heatmap' | 'repos';
type AnimPhase = 'intro' | 'heatmap' | 'settled';

interface OverviewViewProps {
  profile: ProfileData;
  theme: Theme;
  cols: number;
  rows: number;
  viewportWidth: number;
  viewportHeight: number;
  remoteStatus: RemoteSyncStatus;
  githubStats: GitHubStatsSnapshot | null;
  statsStatus: 'loading' | 'ready' | 'unavailable';
  statsSource?: RemoteDataSource;
  statsIsSnapshot?: boolean;
  isTabActive: boolean;
  isFocused: boolean;
  focusPane: OverviewFocusPane;
  onChangeFocusPane: (pane: OverviewFocusPane) => void;
  noAnim?: boolean;
  noGlow?: boolean;
  animAlreadyPlayed?: boolean;
  onAnimComplete?: () => void;
  onExitFocus: () => void;
  onRefreshStats: () => void;
  onJumpToProject: (projectId: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  profile,
  theme,
  cols,
  rows,
  viewportWidth,
  viewportHeight,
  remoteStatus,
  githubStats,
  statsStatus,
  statsSource,
  statsIsSnapshot = false,
  isTabActive,
  isFocused,
  focusPane,
  onChangeFocusPane,
  noAnim = false,
  noGlow = false,
  animAlreadyPlayed = false,
  onAnimComplete,
  onExitFocus,
  onRefreshStats,
  onJumpToProject,
}) => {
  const layout = getOverviewLayout(cols, rows, viewportWidth, viewportHeight);
  const rawCompact = !layout.showBanner || viewportHeight < 16;
  const mediumMode = !rawCompact && !layout.spacedHeatmap;
  const bannerTier = rawCompact
    ? 'wordmark'
    : selectBannerTier({
        viewportWidth,
        viewportHeight,
        mediumMode,
        showMonths: layout.showMonths,
      });
  const compactMode = rawCompact || bannerTier === 'wordmark';

  const animDisabled =
    noAnim || Boolean(process.env.NO_COLOR) || !process.stdout.isTTY;

  const [animPhase, setAnimPhase] = useState<AnimPhase>(() =>
    animDisabled || animAlreadyPlayed ? 'settled' : 'intro'
  );
  const [bannerIntroDone, setBannerIntroDone] = useState(
    () => animDisabled || animAlreadyPlayed || bannerTier === 'wordmark'
  );
  const [typedChars, setTypedChars] = useState(() =>
    animDisabled || animAlreadyPlayed ? Number.MAX_SAFE_INTEGER : 0
  );
  const [revealedWeeks, setRevealedWeeks] = useState(() =>
    animDisabled || animAlreadyPlayed ? Number.MAX_SAFE_INTEGER : 0
  );
  const [telemetryPulseKey, setTelemetryPulseKey] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [heatmapCursor, setHeatmapCursor] = useState<{ weekOffset: number; day: number }>({
    weekOffset: 0,
    day: 1,
  });
  const [cursorInitialized, setCursorInitialized] = useState(false);
  const [selectedRepoIdx, setSelectedRepoIdx] = useState(0);
  const [specsExpanded, setSpecsExpanded] = useState(false);
  const [actionNote, setActionNote] = useState('');

  const fullTitle =
    profile.specs.find(([k]) => k.toLowerCase() === 'title')?.[1] || profile.role;

  // Initialize cursor on the most recent active contribution day once calendar arrives.
  const visibleWeeks = useMemo(() => {
    const weeks = githubStats?.calendar?.weeks ?? [];
    return weeks.slice(-layout.heatmapWeeks);
  }, [githubStats?.calendar?.weeks, layout.heatmapWeeks]);

  useEffect(() => {
    if (cursorInitialized || visibleWeeks.length === 0) return;
    let foundOffset = 0;
    let foundDay = 0;
    let found = false;

    for (let offset = 0; offset < visibleWeeks.length && !found; offset++) {
      const week = visibleWeeks[visibleWeeks.length - 1 - offset];
      if (!week) continue;
      for (let d = 6; d >= 0; d--) {
        if ((week.days[d] ?? 0) > 0) {
          foundOffset = offset;
          foundDay = d;
          found = true;
          break;
        }
      }
    }

    setHeatmapCursor({ weekOffset: foundOffset, day: found ? foundDay : 1 });
    setCursorInitialized(true);
  }, [cursorInitialized, visibleWeeks]);

  const effectiveFocusPane: OverviewFocusPane =
    visibleWeeks.length > 0 ? focusPane : 'repos';

  useEffect(() => {
    if (!isFocused) {
      setActionNote('');
    }
  }, [isFocused]);

  useEffect(() => {
    if (statsStatus !== 'loading' && actionNote.startsWith('Refreshing')) {
      setActionNote('');
    }
  }, [statsStatus, actionNote]);

  // Neon power-on banner intro (~1.55s) + concurrent title typewriter (~0.8s)
  useEffect(() => {
    if (animPhase !== 'intro') return;
    if (animDisabled || animAlreadyPlayed) {
      setBannerIntroDone(true);
      setTypedChars(Number.MAX_SAFE_INTEGER);
      setRevealedWeeks(Number.MAX_SAFE_INTEGER);
      setAnimPhase('settled');
      onAnimComplete?.();
      return;
    }

    const totalLen = Array.from(fullTitle).length;
    const bannerReady = bannerIntroDone || bannerTier === 'wordmark';
    if (typedChars >= totalLen && bannerReady) {
      if (visibleWeeks.length > 0) {
        setAnimPhase('heatmap');
      } else if (statsStatus !== 'loading') {
        setRevealedWeeks(Number.MAX_SAFE_INTEGER);
        setAnimPhase('settled');
        onAnimComplete?.();
      }
      return;
    }

    if (typedChars >= totalLen) return;

    const stepSize = Math.max(1, Math.ceil(totalLen / 18));
    const timer = setInterval(() => {
      setTypedChars((prev) => {
        const next = prev + stepSize;
        if (next >= totalLen) {
          clearInterval(timer);
          return Number.MAX_SAFE_INTEGER;
        }
        return next;
      });
    }, 42);

    return () => clearInterval(timer);
  }, [
    animPhase,
    animDisabled,
    animAlreadyPlayed,
    bannerIntroDone,
    bannerTier,
    fullTitle,
    typedChars,
    visibleWeeks.length,
    statsStatus,
    onAnimComplete,
  ]);

  // Column-by-column heatmap fill animation (~1.0s) after banner intro settles
  useEffect(() => {
    if (animPhase !== 'heatmap') return;
    const totalCols = visibleWeeks.length;
    if (animDisabled || totalCols === 0) {
      setRevealedWeeks(Number.MAX_SAFE_INTEGER);
      setAnimPhase('settled');
      onAnimComplete?.();
      return;
    }

    const intervalMs = Math.max(40, Math.floor(1000 / totalCols));
    const timer = setInterval(() => {
      setRevealedWeeks((prev) => {
        const next = prev + 1;
        if (next >= totalCols) {
          clearInterval(timer);
          setAnimPhase('settled');
          onAnimComplete?.();
          return Number.MAX_SAFE_INTEGER;
        }
        return next;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [animPhase, animDisabled, visibleWeeks.length, onAnimComplete]);

  // Pulse circuit traces once whenever fresh live stats hydrate or finish refreshing after settle.
  const prevStatsStampRef = useRef<string | undefined>(
    statsStatus === 'ready' && !statsIsSnapshot ? githubStats?.updatedAt : undefined
  );
  useEffect(() => {
    const liveStamp = statsStatus === 'ready' && !statsIsSnapshot ? githubStats?.updatedAt : undefined;
    if (liveStamp && liveStamp !== prevStatsStampRef.current && animPhase === 'settled' && !animDisabled) {
      setTelemetryPulseKey((k) => k + 1);
    }
    if (liveStamp) {
      prevStatsStampRef.current = liveStamp;
    } else if (statsStatus === 'loading') {
      prevStatsStampRef.current = undefined;
    }
  }, [statsStatus, statsIsSnapshot, githubStats?.updatedAt, animPhase, animDisabled]);

  // Refresh uptime once per minute after animations settle so Ink never blinks at 1Hz.
  useEffect(() => {
    if (
      animDisabled ||
      animPhase !== 'settled' ||
      !isTabActive ||
      !githubStats?.createdAt
    ) {
      return;
    }

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);

    return () => clearInterval(timer);
  }, [animDisabled, animPhase, isTabActive, githubStats?.createdAt]);

  // Mark animation skipped/done if user leaves Home tab mid-animation.
  useEffect(() => {
    return () => {
      onAnimComplete?.();
    };
  }, [onAnimComplete]);

  const handleLinkHotkey = (input: string): boolean => {
    switch (input) {
      case 'g': {
        const url = profile.links.github;
        setActionNote(`Opening ${url.replace(/^https?:\/\//, '')}`);
        void safeOpenUrl(url).then((ok) => {
          if (!ok) setActionNote(`Could not open ${url.replace(/^https?:\/\//, '')}`);
        });
        return true;
      }
      case 'l': {
        const url = profile.links.linkedin;
        setActionNote('Opening linkedin.com/in/…');
        void safeOpenUrl(url).then((ok) => {
          if (!ok) setActionNote('Could not open LinkedIn profile');
        });
        return true;
      }
      case 'c': {
        const url = profile.links.leetcode;
        if (!url) return false;
        setActionNote(`Opening ${url.replace(/^https?:\/\//, '')}`);
        void safeOpenUrl(url).then((ok) => {
          if (!ok) setActionNote(`Could not open ${url.replace(/^https?:\/\//, '')}`);
        });
        return true;
      }
      case 'm': {
        const email = profile.links.email;
        setActionNote(`Opening mailto:${email}`);
        void safeOpenEmail(email).then((ok) => {
          if (!ok) setActionNote(`Could not open mail client for ${email}`);
        });
        return true;
      }
      default:
        return false;
    }
  };

  // Any keypress skips active animation immediately without swallowing navigation keys.
  useInput(
    (input, key) => {
      if (key.ctrl && input === 'c') return;
      if (animPhase !== 'settled') {
        setBannerIntroDone(true);
        setTypedChars(Number.MAX_SAFE_INTEGER);
        setRevealedWeeks(Number.MAX_SAFE_INTEGER);
        setAnimPhase('settled');
        onAnimComplete?.();
      }
    },
    { isActive: isTabActive && animPhase !== 'settled' }
  );

  // Global Home-tab actions usable directly in NAV mode (hotkeys, refresh, compact toggle).
  useInput(
    (input) => {
      if (handleLinkHotkey(input)) return;

      if (input === 'r') {
        setActionNote('Refreshing GitHub snapshot...');
        onRefreshStats();
        return;
      }

      if (input === 'i' && compactMode) {
        setSpecsExpanded((prev) => !prev);
        return;
      }

      if (!githubStats && input === 'o') {
        setActionNote(`Opening ${profile.links.github}`);
        void safeOpenUrl(profile.links.github).then((ok) => {
          if (!ok) setActionNote(`Could not open ${profile.links.github}`);
        });
      }
    },
    { isActive: isTabActive && !isFocused }
  );

  // Focused Mode (MODE: HOME): Heatmap cursor, Repo index selection, Tab, Enter, o, r, hotkeys, Esc/←
  useInput(
    (input, key) => {
      if (key.escape) {
        onExitFocus();
        return;
      }

      if (handleLinkHotkey(input)) return;

      if (input === 'r') {
        setActionNote('Refreshing GitHub snapshot...');
        onRefreshStats();
        return;
      }

      if (input === 'i' && compactMode) {
        setSpecsExpanded((prev) => !prev);
        return;
      }

      if (key.tab) {
        setActionNote('');
        const hasHeatmap = visibleWeeks.length > 0;
        const hasRepos = (githubStats?.repos.length ?? 0) > 0;
        if (key.shift) {
          // Reverse 3-zone ring: Build Index (2) -> Contributions (1) -> Navigation (0)
          if (effectiveFocusPane === 'repos' && hasHeatmap) {
            onChangeFocusPane('heatmap');
          } else {
            onExitFocus();
          }
        } else {
          // Forward 3-zone ring: Contributions (1) -> Build Index (2) -> Navigation (0)
          if (effectiveFocusPane === 'heatmap' && hasRepos) {
            onChangeFocusPane('repos');
          } else {
            onExitFocus();
          }
        }
        return;
      }

      const repos = githubStats?.repos ?? [];

      if (effectiveFocusPane === 'heatmap' && visibleWeeks.length > 0) {
        const shownCount = visibleWeeks.length;
        const clampOffset = (off: number) => Math.max(0, Math.min(off, shownCount - 1));
        const clampDay = (d: number) => Math.max(0, Math.min(d, 6));
        const safeOffset = clampOffset(heatmapCursor.weekOffset);
        const curWeekIdx = shownCount - 1 - safeOffset;

        if (key.leftArrow || input === 'h') {
          if (curWeekIdx <= 0) {
            onExitFocus();
            return;
          }
          setHeatmapCursor((p) => {
            const o = clampOffset(p.weekOffset);
            return o < shownCount - 1 ? { weekOffset: o + 1, day: clampDay(p.day) } : p;
          });
          setActionNote('');
          return;
        }

        if (key.rightArrow) {
          if (curWeekIdx >= shownCount - 1) {
            if (repos.length > 0) {
              onChangeFocusPane('repos');
            }
            setActionNote('');
            return;
          }
          setHeatmapCursor((p) => {
            const o = clampOffset(p.weekOffset);
            return o > 0 ? { weekOffset: o - 1, day: clampDay(p.day) } : p;
          });
          setActionNote('');
          return;
        }

        if (key.upArrow || input === 'k') {
          setHeatmapCursor((p) => {
            const d = clampDay(p.day);
            const o = clampOffset(p.weekOffset);
            if (d > 0) return { weekOffset: o, day: d - 1 };
            if (o < shownCount - 1) return { weekOffset: o + 1, day: 6 };
            return p;
          });
          setActionNote('');
          return;
        }

        if (key.downArrow || input === 'j') {
          setHeatmapCursor((p) => {
            const d = clampDay(p.day);
            const o = clampOffset(p.weekOffset);
            if (d < 6) return { weekOffset: o, day: d + 1 };
            if (o > 0) return { weekOffset: o - 1, day: 0 };
            return p;
          });
          setActionNote('');
          return;
        }

        if (input === 'o') {
          setActionNote(`Opening ${profile.links.github}`);
          void safeOpenUrl(profile.links.github).then((ok) => {
            if (!ok) setActionNote(`Could not open ${profile.links.github}`);
          });
          return;
        }
      }

      if (key.leftArrow) {
        setActionNote('');
        if (visibleWeeks.length > 0) {
          onChangeFocusPane('heatmap');
        } else {
          onExitFocus();
        }
        return;
      }

      if (key.rightArrow) {
        return;
      }

      if (repos.length === 0) {
        const featuredCount = Math.min(3, profile.projects.length);
        if (statsStatus === 'unavailable' && featuredCount > 0) {
          if (key.upArrow || input === 'k') {
            setSelectedRepoIdx((prev) => (prev > 0 ? prev - 1 : featuredCount - 1));
            setActionNote('');
            return;
          }
          if (key.downArrow || input === 'j') {
            setSelectedRepoIdx((prev) => (prev < featuredCount - 1 ? prev + 1 : 0));
            setActionNote('');
            return;
          }
          if (key.return) {
            const target = profile.projects[Math.min(selectedRepoIdx, featuredCount - 1)];
            if (target) onJumpToProject(target.id);
            return;
          }
        } else if (key.return && profile.projects[0]) {
          onJumpToProject(profile.projects[0].id);
          return;
        }
        if (input === 'o') {
          setActionNote(`Opening ${profile.links.github}`);
          void safeOpenUrl(profile.links.github).then((ok) => {
            if (!ok) setActionNote(`Could not open ${profile.links.github}`);
          });
        }
        return;
      }

      if (key.upArrow || input === 'k') {
        setSelectedRepoIdx((prev) => (prev > 0 ? prev - 1 : repos.length - 1));
        setActionNote('');
        return;
      }

      if (key.downArrow || input === 'j') {
        setSelectedRepoIdx((prev) => (prev < repos.length - 1 ? prev + 1 : 0));
        setActionNote('');
        return;
      }

      const activeRepo = repos[Math.min(selectedRepoIdx, repos.length - 1)];
      if (!activeRepo) return;

      if (key.return) {
        const matched = matchProjectForRepo(activeRepo.name, profile.projects);
        if (matched) {
          onJumpToProject(matched.id);
        } else {
          setActionNote(`${activeRepo.name}: press [o] to open on GitHub`);
        }
        return;
      }

      if (input === 'o') {
        const owner = githubStats?.username || profile.githubUsername;
        const repoUrl = `https://github.com/${owner}/${activeRepo.name}`;
        setActionNote(`Opening github.com/${owner}/${activeRepo.name}`);
        void safeOpenUrl(repoUrl).then((ok) => {
          if (!ok) setActionNote(`Could not open github.com/${owner}/${activeRepo.name}`);
        });
      }
    },
    { isActive: isTabActive && isFocused }
  );

  const visitor = getVisitorInfo(cols, rows, theme.id);

  const dateTag =
    profile.updatedAt && !Number.isNaN(new Date(profile.updatedAt).getTime())
      ? ` • ${new Date(profile.updatedAt).toISOString().slice(0, 10)}`
      : '';
  const syncBadge =
    remoteStatus === 'raw' || remoteStatus === 'mirror'
      ? `[data: ${remoteStatus}${dateTag}]`
      : '[data: bundled]';

  // Bottom zone width distribution: wide screens get spacious 2-col heatmap alongside compact Build Index.
  const gapBottom = compactMode ? 1 : cols >= 140 ? 3 : 2;
  const heatmapWidth = compactMode
    ? 20
    : mediumMode
      ? 28
      : Math.min(viewportWidth - 41 - gapBottom, 4 + layout.heatmapWeeks * 2 + 2);
  const repoWidth = Math.max(22, viewportWidth - heatmapWidth - gapBottom);

  const shownWeeksCount = visibleWeeks.length;
  const safeOffset = Math.min(heatmapCursor.weekOffset, Math.max(0, shownWeeksCount - 1));
  const cursorWeekIdx = Math.max(0, shownWeeksCount - 1 - safeOffset);
  const safeDayIdx = Math.max(0, Math.min(heatmapCursor.day, 6));

  let activeCursorText: string | undefined;
  if (shownWeeksCount > 0 && visibleWeeks[cursorWeekIdx]) {
    const wk = visibleWeeks[cursorWeekIdx]!;
    const count = wk.days[safeDayIdx] ?? 0;
    const dateLabel = formatCalendarDayLabel(wk.firstDay, safeDayIdx);
    const noun = count === 1 ? 'contribution' : 'contributions';
    activeCursorText = `${dateLabel} · ${count} ${noun}`;
  }

  const activityGlowFactor = useMemo(
    () => computeActivityGlowFactor(githubStats?.calendar?.weeks),
    [githubStats?.calendar?.weeks]
  );

  const handleBannerIntroComplete = useCallback(() => {
    setBannerIntroDone(true);
  }, []);

  return (
    <Box flexDirection="column" flexGrow={1} justifyContent="space-between">
      <IdentityPanel
        profile={profile}
        theme={theme}
        visitor={visitor}
        bannerTier={bannerTier}
        showVisitor={layout.showVisitor}
        compactMode={compactMode}
        mediumMode={mediumMode}
        columnWidth={viewportWidth}
        remoteStatus={remoteStatus}
        createdAt={githubStats?.createdAt}
        nowMs={nowMs}
        visibleTitleChars={typedChars}
        specsExpanded={specsExpanded}
        actionNote={actionNote}
        noGlow={noGlow}
        noAnim={animDisabled}
        isTabActive={isTabActive}
        bannerIntroEnabled={!animDisabled && !animAlreadyPlayed && isTabActive && animPhase === 'intro'}
        onBannerIntroComplete={handleBannerIntroComplete}
        activityGlowFactor={activityGlowFactor}
        telemetryPulseKey={telemetryPulseKey}
        sizeKey={`${cols}x${rows}`}
      />

      {!compactMode && (
        <Box flexDirection="column">
          <Box justifyContent="space-between" gap={1}>
            {githubStats ? (
              <Text wrap="truncate-end">
                {githubStats.calendar ? (
                  <>
                    <Text color={theme.primary} bold>{githubStats.calendar.totalContributions}</Text>
                    <Text color={theme.text} bold>{mediumMode ? ' CONTRIB' : ' CONTRIBUTIONS'}</Text>
                    <Text color={theme.muted}>{mediumMode ? ' • ' : '  •  '}</Text>
                  </>
                ) : null}
                <Text color={theme.secondary} bold>{githubStats.publicRepos}</Text>
                <Text color={theme.text}>{mediumMode ? ' REPOS' : ' PUBLIC REPOS'}</Text>
                <Text color={theme.muted}>{mediumMode ? ' • ' : '  •  '}</Text>
                <Text color={theme.accent} bold>{githubStats.followers}</Text>
                <Text color={theme.text}>{mediumMode ? ' FOL' : ' FOLLOWERS'}</Text>
                <Text color={theme.muted}>{mediumMode ? ' • ' : '  •  '}</Text>
                <Text color={theme.text} bold>{githubStats.following}</Text>
                <Text color={theme.text}>{mediumMode ? ' FLWG' : ' FOLLOWING'}</Text>
              </Text>
            ) : (
              <Text color={theme.muted}>@{profile.githubUsername}</Text>
            )}
            <Box flexShrink={0}>
              <Text color={theme.muted}>{syncBadge}</Text>
            </Box>
          </Box>
          <Text color={theme.muted}>{'─'.repeat(Math.max(10, viewportWidth))}</Text>
        </Box>
      )}

      {githubStats ? (
        <Box flexDirection="row" gap={gapBottom}>
          <Heatmap
            calendar={githubStats.calendar}
            theme={theme}
            maxWeeks={layout.heatmapWeeks}
            spacedCells={layout.spacedHeatmap}
            shownDayLabels={layout.heatmapDays}
            showMonths={layout.showMonths}
            boxWidth={heatmapWidth}
            cursorWeekIdx={cursorWeekIdx}
            cursorDayIdx={safeDayIdx}
            isFocused={isFocused && effectiveFocusPane === 'heatmap'}
            revealedWeeks={revealedWeeks}
          />
          <RepoIndex
            repos={githubStats.repos}
            updatedAt={githubStats.updatedAt}
            theme={theme}
            maxRepos={layout.maxRepos}
            selectedIdx={selectedRepoIdx}
            isFocused={isFocused && effectiveFocusPane === 'repos'}
            boxWidth={repoWidth}
            compactMode={compactMode}
            cursorHint={activeCursorText}
            actionNote={compactMode ? actionNote : ''}
          />
        </Box>
      ) : statsStatus === 'loading' ? (
        <Box flexDirection="row" gap={gapBottom}>
          <Heatmap
            isLoading
            theme={theme}
            maxWeeks={layout.heatmapWeeks}
            spacedCells={layout.spacedHeatmap}
            shownDayLabels={layout.heatmapDays}
            showMonths={layout.showMonths}
            boxWidth={heatmapWidth}
            cursorWeekIdx={0}
            cursorDayIdx={1}
            isFocused={false}
          />
          <FeaturedWork
            projects={profile.projects}
            skills={profile.skills}
            githubUsername={profile.githubUsername}
            theme={theme}
            boxWidth={repoWidth}
            compactMode={compactMode}
            mode="loading"
            showHandleInHeader={compactMode}
          />
        </Box>
      ) : (
        <FeaturedWork
          projects={profile.projects}
          skills={profile.skills}
          githubUsername={profile.githubUsername}
          theme={theme}
          boxWidth={viewportWidth}
          compactMode={compactMode}
          mode="offline"
          showHandleInHeader={compactMode}
          selectedIdx={Math.min(selectedRepoIdx, Math.max(0, profile.projects.slice(0, 3).length - 1))}
          isFocused={isFocused}
        />
      )}

      <StatusLine
        stats={githubStats}
        statsStatus={statsStatus}
        statsSource={statsSource}
        statsIsSnapshot={statsIsSnapshot}
        theme={theme}
        maxWidth={viewportWidth}
        compactMode={compactMode}
        cursorInfo={isFocused && effectiveFocusPane === 'heatmap' ? activeCursorText : undefined}
      />
    </Box>
  );
};
