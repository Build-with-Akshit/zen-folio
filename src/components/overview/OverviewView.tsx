import React, { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { safeOpenUrl } from '../../remote.js';
import { formatCalendarDayLabel } from '../../time.js';
import type {
  GitHubStatsSnapshot,
  ProfileData,
  RemoteDataSource,
  Theme,
} from '../../types.js';
import { getVisitorInfo } from '../../visitor.js';
import type { RemoteSyncStatus } from '../BootScreen.js';
import { Heatmap } from './Heatmap.js';
import { IdentityPanel } from './IdentityPanel.js';
import { getOverviewLayout, matchProjectForRepo } from './layout.js';
import { RepoIndex } from './RepoIndex.js';
import { StatusLine } from './StatusLine.js';
import { VisitorPanel } from './VisitorPanel.js';

type OverviewFocusPane = 'heatmap' | 'repos';
type AnimPhase = 'typewriter' | 'heatmap' | 'settled';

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
  isTabActive: boolean;
  isFocused: boolean;
  noAnim?: boolean;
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
  isTabActive,
  isFocused,
  noAnim = false,
  animAlreadyPlayed = false,
  onAnimComplete,
  onExitFocus,
  onRefreshStats,
  onJumpToProject,
}) => {
  const layout = getOverviewLayout(cols, rows, viewportWidth, viewportHeight);
  const compactMode = !layout.showBanner || viewportHeight < 16;
  const mediumMode = !compactMode && layout.visitorAsStrip;
  const visitorWidth = layout.showVisitor && !layout.visitorAsStrip ? 20 : 0;
  const identityWidth =
    visitorWidth > 0 ? Math.max(40, viewportWidth - visitorWidth - 1) : viewportWidth;

  const animDisabled =
    noAnim || Boolean(process.env.NO_COLOR) || !process.stdout.isTTY;

  const [animPhase, setAnimPhase] = useState<AnimPhase>(() =>
    animDisabled || animAlreadyPlayed ? 'settled' : 'typewriter'
  );
  const [typedChars, setTypedChars] = useState(() =>
    animDisabled || animAlreadyPlayed ? Number.MAX_SAFE_INTEGER : 0
  );
  const [revealedWeeks, setRevealedWeeks] = useState(() =>
    animDisabled || animAlreadyPlayed ? Number.MAX_SAFE_INTEGER : 0
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [focusPane, setFocusPane] = useState<OverviewFocusPane>('heatmap');
  const [weekOffsetFromEnd, setWeekOffsetFromEnd] = useState(0);
  const [dayIdx, setDayIdx] = useState(1);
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

    setWeekOffsetFromEnd(foundOffset);
    setDayIdx(found ? foundDay : 1);
    setCursorInitialized(true);
  }, [cursorInitialized, visibleWeeks]);

  const effectiveFocusPane: OverviewFocusPane =
    visibleWeeks.length > 0 ? focusPane : 'repos';

  useEffect(() => {
    if (!isFocused) {
      setActionNote('');
    }
  }, [isFocused]);

  // Stage 4: Typewriter title animation (~0.8s)
  useEffect(() => {
    if (animPhase !== 'typewriter') return;
    if (animDisabled || animAlreadyPlayed) {
      setTypedChars(Number.MAX_SAFE_INTEGER);
      setRevealedWeeks(Number.MAX_SAFE_INTEGER);
      setAnimPhase('settled');
      onAnimComplete?.();
      return;
    }

    const totalLen = Array.from(fullTitle).length;
    if (typedChars >= totalLen) {
      if (visibleWeeks.length > 0) {
        setAnimPhase('heatmap');
      } else if (statsStatus !== 'loading') {
        setRevealedWeeks(Number.MAX_SAFE_INTEGER);
        setAnimPhase('settled');
        onAnimComplete?.();
      }
      return;
    }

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
    fullTitle,
    typedChars,
    visibleWeeks.length,
    statsStatus,
    onAnimComplete,
  ]);

  // Stage 4: Column-by-column heatmap fill animation (~1.0s) after typewriter finishes
  useEffect(() => {
    if (animPhase !== 'heatmap') return;
    const totalCols = visibleWeeks.length;
    if (animDisabled || totalCols === 0) {
      setRevealedWeeks(Number.MAX_SAFE_INTEGER);
      setAnimPhase('settled');
      onAnimComplete?.();
      return;
    }

    const intervalMs = Math.max(30, Math.floor(1000 / totalCols));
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

  // Stage 4: Uptime 1s ticker ONLY after animations settle & never when disabled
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
    }, 1000);

    return () => clearInterval(timer);
  }, [animDisabled, animPhase, isTabActive, githubStats?.createdAt]);

  // Mark animation skipped/done if user leaves Home tab mid-animation.
  useEffect(() => {
    return () => {
      onAnimComplete?.();
    };
  }, [onAnimComplete]);

  // Any keypress skips active animation immediately without swallowing navigation keys.
  useInput(
    (input, key) => {
      if (key.ctrl && input === 'c') return;
      if (animPhase !== 'settled') {
        setTypedChars(Number.MAX_SAFE_INTEGER);
        setRevealedWeeks(Number.MAX_SAFE_INTEGER);
        setAnimPhase('settled');
        onAnimComplete?.();
      }
    },
    { isActive: isTabActive && animPhase !== 'settled' }
  );

  // Global Home-tab actions usable even before entering focus (refresh, compact spec toggle).
  useInput(
    (input, key) => {
      if (input === 'r') {
        setActionNote('Refreshing GitHub snapshot...');
        onRefreshStats();
        return;
      }

      if (input === 'i' && compactMode) {
        setSpecsExpanded((prev) => !prev);
        return;
      }

      if (!githubStats && !isFocused && input === 'o') {
        setActionNote(`Opening ${profile.links.github}`);
        void safeOpenUrl(profile.links.github).then((ok) => {
          if (!ok) setActionNote(`Could not open ${profile.links.github}`);
        });
      }

      void key;
    },
    { isActive: isTabActive && !isFocused }
  );

  // Focused Mode (MODE: HOME): Heatmap cursor, Repo index selection, Tab, Enter, o, r, Esc/←
  useInput(
    (input, key) => {
      if (key.escape) {
        onExitFocus();
        return;
      }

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
        if (visibleWeeks.length > 0 && (githubStats?.repos.length ?? 0) > 0) {
          setFocusPane(effectiveFocusPane === 'heatmap' ? 'repos' : 'heatmap');
        }
        return;
      }

      const repos = githubStats?.repos ?? [];

      // Heatmap navigation
      if (effectiveFocusPane === 'heatmap' && visibleWeeks.length > 0) {
        const shownCount = visibleWeeks.length;
        const safeOffset = Math.min(weekOffsetFromEnd, shownCount - 1);
        const curWeekIdx = shownCount - 1 - safeOffset;

        if (key.leftArrow || input === 'h') {
          if (curWeekIdx <= 0) {
            onExitFocus();
            return;
          }
          setWeekOffsetFromEnd(safeOffset + 1);
          setActionNote('');
          return;
        }

        if (key.rightArrow || input === 'l') {
          const nextWeekIdx = (curWeekIdx + 1) % shownCount;
          setWeekOffsetFromEnd(shownCount - 1 - nextWeekIdx);
          setActionNote('');
          return;
        }

        if (key.upArrow || input === 'k') {
          setDayIdx((prev) => (prev > 0 ? prev - 1 : 6));
          setActionNote('');
          return;
        }

        if (key.downArrow || input === 'j') {
          setDayIdx((prev) => (prev < 6 ? prev + 1 : 0));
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

      // Repo index navigation (or offline fallback)
      if (key.leftArrow) {
        onExitFocus();
        return;
      }

      if (repos.length === 0) {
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
          setActionNote(`No project details for ${activeRepo.name} — press [o] for GitHub`);
        }
        return;
      }

      if (input === 'o') {
        const owner = githubStats?.username || profile.githubUsername;
        const repoUrl = `https://github.com/${owner}/${activeRepo.name}`;
        setActionNote(`Opening ${repoUrl}`);
        void safeOpenUrl(repoUrl).then((ok) => {
          if (!ok) setActionNote(`Could not open ${repoUrl}`);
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

  const heatmapWidth = compactMode ? 20 : mediumMode ? 28 : 38;
  const gapBottom = compactMode ? 1 : 2;
  const repoWidth = Math.max(22, viewportWidth - heatmapWidth - gapBottom);

  const shownWeeksCount = visibleWeeks.length;
  const safeOffset = Math.min(weekOffsetFromEnd, Math.max(0, shownWeeksCount - 1));
  const cursorWeekIdx = Math.max(0, shownWeeksCount - 1 - safeOffset);
  const safeDayIdx = Math.max(0, Math.min(dayIdx, 6));

  let activeCursorText: string | undefined;
  if (shownWeeksCount > 0 && visibleWeeks[cursorWeekIdx]) {
    const wk = visibleWeeks[cursorWeekIdx]!;
    const count = wk.days[safeDayIdx] ?? 0;
    const dateLabel = formatCalendarDayLabel(wk.firstDay, safeDayIdx);
    const noun = count === 1 ? 'contribution' : 'contributions';
    activeCursorText = `${dateLabel} · ${count} ${noun}`;
  }

  return (
    <Box flexDirection="column" flexGrow={1} justifyContent="space-between">
      <Box flexDirection="column">
        {!compactMode && (
          <Box justifyContent="space-between" gap={1}>
            <Text color={theme.primary} bold>
              OVERVIEW // SYSTEM CONSOLE
            </Text>
            <Text color={theme.muted}>{syncBadge}</Text>
          </Box>
        )}

        <Box flexDirection="row" gap={1}>
          <IdentityPanel
            profile={profile}
            theme={theme}
            showBanner={layout.showBanner}
            compactMode={compactMode}
            mediumMode={mediumMode}
            columnWidth={identityWidth}
            remoteStatus={remoteStatus}
            createdAt={githubStats?.createdAt}
            nowMs={nowMs}
            visibleTitleChars={typedChars}
            specsExpanded={specsExpanded}
          />
          {layout.showVisitor && !layout.visitorAsStrip && (
            <VisitorPanel
              visitor={visitor}
              theme={theme}
              mode="column"
              maxWidth={visitorWidth}
            />
          )}
        </Box>

        {layout.showVisitor && layout.visitorAsStrip && (
          <VisitorPanel
            visitor={visitor}
            theme={theme}
            mode="strip"
            maxWidth={viewportWidth}
          />
        )}

        {!compactMode && !mediumMode && (
          <Text color={theme.muted}>{'─'.repeat(Math.max(10, viewportWidth))}</Text>
        )}

        {githubStats ? (
          <Box flexDirection="row" gap={gapBottom}>
            <Heatmap
              calendar={githubStats.calendar}
              theme={theme}
              maxWeeks={layout.heatmapWeeks}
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
              actionNote={actionNote}
            />
          </Box>
        ) : (
          <Box flexDirection="column" marginTop={compactMode ? 0 : 1}>
            <Text color={theme.secondary} bold>
              GITHUB TELEMETRY (@{profile.githubUsername})
            </Text>
            <Text color={statsStatus === 'loading' ? theme.accent : theme.danger}>
              {statsStatus === 'loading'
                ? 'Loading GitHub stats snapshot...'
                : `GitHub stats unavailable. Visit github.com/${profile.githubUsername}`}
            </Text>
            {actionNote && <Text color={theme.success}>✓ {actionNote}</Text>}
          </Box>
        )}
      </Box>

      <StatusLine
        stats={githubStats}
        statsStatus={statsStatus}
        statsSource={statsSource}
        theme={theme}
        maxWidth={viewportWidth}
        compactMode={compactMode}
        cursorInfo={isFocused && effectiveFocusPane === 'heatmap' ? activeCursorText : undefined}
      />
    </Box>
  );
};
