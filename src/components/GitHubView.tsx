import React, { useCallback, useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { fetchRemoteGitHubStats, safeOpenUrl } from '../remote.js';
import type { GitHubRepoSummary, ProfileData, RemoteDataSource, Theme } from '../types.js';

interface GitHubDisplayStats {
  publicRepos: number;
  followers: number;
  following: number;
  repos: GitHubRepoSummary[];
  updatedAtLabel: string;
  source: RemoteDataSource;
}

type FetchState =
  | { status: 'loading' }
  | { status: 'ready'; data: GitHubDisplayStats }
  | { status: 'unavailable' };

interface GitHubViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportHeight: number;
  isActive: boolean;
}

const SESSION_CACHE_TTL_MS = 5 * 60 * 1000;
const sessionCache = new Map<string, { stats: GitHubDisplayStats; cachedAt: number }>();

function formatSnapshotTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'cached';
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

export const GitHubView: React.FC<GitHubViewProps> = ({
  profile,
  theme,
  viewportHeight,
  isActive,
}) => {
  const [state, setState] = useState<FetchState>(() => {
    const cached = sessionCache.get(profile.githubUsername);
    if (cached && Date.now() - cached.cachedAt < SESSION_CACHE_TTL_MS) {
      return { status: 'ready', data: cached.stats };
    }
    return { status: 'loading' };
  });
  const [refreshTick, setRefreshTick] = useState(0);
  const [actionMsg, setActionMsg] = useState('');

  const triggerRefresh = useCallback(() => {
    setActionMsg('');
    setState({ status: 'loading' });
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const forceRefresh = refreshTick > 0;
    const cached = sessionCache.get(profile.githubUsername);
    if (!forceRefresh && cached && Date.now() - cached.cachedAt < SESSION_CACHE_TTL_MS) {
      setState({ status: 'ready', data: cached.stats });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    let cancelled = false;

    async function load(): Promise<void> {
      const result = await fetchRemoteGitHubStats(
        profile.githubUsername,
        undefined,
        5000,
        controller.signal
      );

      if (cancelled) return;
      if (!result) {
        setState({ status: 'unavailable' });
        return;
      }

      const displayStats: GitHubDisplayStats = {
        publicRepos: result.data.publicRepos,
        followers: result.data.followers,
        following: result.data.following,
        repos: result.data.repos,
        updatedAtLabel: formatSnapshotTime(result.data.updatedAt),
        source: result.source,
      };
      sessionCache.set(profile.githubUsername, {
        stats: displayStats,
        cachedAt: Date.now(),
      });
      setState({ status: 'ready', data: displayStats });
    }

    void load().finally(() => clearTimeout(timeout));

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [profile.githubUsername, refreshTick]);

  useInput(
    (input) => {
      if (input === 'r') {
        triggerRefresh();
        return;
      }
      if (input === 'o') {
        setActionMsg(`Opening ${profile.links.github}`);
        void safeOpenUrl(profile.links.github).then((ok) => {
          if (!ok) setActionMsg(`Could not open ${profile.links.github}`);
        });
      }
    },
    { isActive }
  );

  if (state.status === 'loading') {
    return (
      <Box flexDirection="column" gap={1}>
        <Text color={theme.primary} bold>
          GITHUB // TELEMETRY (@{profile.githubUsername})
        </Text>
        <Text color={theme.accent}>Loading GitHub stats snapshot...</Text>
      </Box>
    );
  }

  if (state.status === 'unavailable') {
    return (
      <Box flexDirection="column" gap={1}>
        <Text color={theme.primary} bold>
          GITHUB // TELEMETRY (@{profile.githubUsername})
        </Text>
        <Box
          borderStyle="round"
          borderColor={theme.danger}
          paddingX={1}
          flexDirection="column"
        >
          <Text color={theme.danger} bold>
            GitHub stats unavailable. Visit github.com/{profile.githubUsername}
          </Text>
        </Box>
        <Text color={theme.muted}>[r] Retry snapshot • [o] Open GitHub in browser</Text>
        {actionMsg && <Text color={theme.success}>✓ {actionMsg}</Text>}
      </Box>
    );
  }

  const { data } = state;

  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between" gap={1}>
        <Text color={theme.primary} bold>
          GITHUB // @{profile.githubUsername}
        </Text>
        <Box flexShrink={0}>
          <Text color={theme.muted}>[r] Refresh • [o] Open</Text>
        </Box>
      </Box>

      <Box flexDirection="row" gap={1} marginTop={viewportHeight < 14 ? 0 : 1}>
        <Box borderStyle="round" borderColor={theme.border} paddingX={1}>
          <Text color={theme.text}>
            Repos: <Text color={theme.accent} bold>{data.publicRepos}</Text>
          </Text>
        </Box>
        <Box borderStyle="round" borderColor={theme.border} paddingX={1}>
          <Text color={theme.text}>
            Followers: <Text color={theme.success} bold>{data.followers}</Text>
          </Text>
        </Box>
        <Box borderStyle="round" borderColor={theme.border} paddingX={1}>
          <Text color={theme.text}>
            Following: <Text color={theme.secondary} bold>{data.following}</Text>
          </Text>
        </Box>
      </Box>

      <Box flexDirection="column" marginTop={viewportHeight < 14 ? 0 : 1}>
        <Box justifyContent="space-between" gap={1}>
          <Text color={theme.secondary} bold>
            Recent Repositories:
          </Text>
          <Text color={theme.muted}>source: {data.source} • {data.updatedAtLabel}</Text>
        </Box>
        {data.repos.slice(0, 4).map((repo) => (
          <Text key={repo.name} color={theme.text}>
            • <Text color={theme.primary}>{repo.name}</Text> — ★ {repo.stars} (
            {repo.language ?? 'Docs'})
          </Text>
        ))}
      </Box>

      {actionMsg && <Text color={theme.success}>✓ {actionMsg}</Text>}
    </Box>
  );
};
