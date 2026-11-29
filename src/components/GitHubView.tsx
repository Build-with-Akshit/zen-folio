import React, { useCallback, useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { safeOpenUrl, sanitizeText } from '../remote.js';
import type { ProfileData, Theme } from '../types.js';

interface RepoSummary {
  name: string;
  stars: number;
  language: string | null;
  fork: boolean;
}

interface GitHubStats {
  publicRepos: number;
  followers: number;
  following: number;
  repos: RepoSummary[];
}

type FetchState =
  | { status: 'loading' }
  | { status: 'ready'; data: GitHubStats }
  | { status: 'offline'; reason: string };

interface GitHubViewProps {
  profile: ProfileData;
  theme: Theme;
  viewportHeight: number;
  isActive: boolean;
}

export const GitHubView: React.FC<GitHubViewProps> = ({
  profile,
  theme,
  viewportHeight,
  isActive,
}) => {
  const [state, setState] = useState<FetchState>({ status: 'loading' });
  const [refreshTick, setRefreshTick] = useState(0);
  const [actionMsg, setActionMsg] = useState('');

  const triggerRefresh = useCallback(() => {
    setActionMsg('');
    setState({ status: 'loading' });
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const headers = {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'zen-folio-akshit',
        };
        const username = encodeURIComponent(profile.githubUsername);
        const [userRes, reposRes] = await Promise.all([
          fetch(`https://api.github.com/users/${username}`, {
            headers,
            signal: controller.signal,
          }),
          fetch(`https://api.github.com/users/${username}/repos?sort=updated&per_page=8`, {
            headers,
            signal: controller.signal,
          }),
        ]);

        if (!userRes.ok || !reposRes.ok) {
          const reason =
            userRes.status === 403 || reposRes.status === 403
              ? 'GitHub API rate limit reached'
              : `GitHub API returned HTTP ${userRes.ok ? reposRes.status : userRes.status}`;
          if (!cancelled) setState({ status: 'offline', reason });
          return;
        }

        const userJson = (await userRes.json()) as Record<string, unknown>;
        const reposJson = (await reposRes.json()) as unknown;
        const repoList: RepoSummary[] = Array.isArray(reposJson)
          ? reposJson
              .filter(
                (r): r is Record<string, unknown> => typeof r === 'object' && r !== null
              )
              .map((r) => ({
                name: sanitizeText(r.name) || 'unknown',
                stars: typeof r.stargazers_count === 'number' ? r.stargazers_count : 0,
                language: r.language ? sanitizeText(r.language) : null,
                fork: Boolean(r.fork),
              }))
          : [];

        const sorted = [...repoList].sort((a, b) => Number(a.fork) - Number(b.fork));

        if (!cancelled) {
          setState({
            status: 'ready',
            data: {
              publicRepos:
                typeof userJson.public_repos === 'number' ? userJson.public_repos : 0,
              followers: typeof userJson.followers === 'number' ? userJson.followers : 0,
              following: typeof userJson.following === 'number' ? userJson.following : 0,
              repos: sorted,
            },
          });
        }
      } catch {
        if (!cancelled) {
          setState({
            status: 'offline',
            reason: 'Network offline or request timed out',
          });
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    void load();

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

  const maxRepos = viewportHeight < 14 ? 4 : 6;

  if (state.status === 'loading') {
    return (
      <Box flexDirection="column" gap={1}>
        <Text color={theme.primary} bold>
          GITHUB // LIVE TELEMETRY (@{profile.githubUsername})
        </Text>
        <Text color={theme.accent}>
          Fetching live stats from api.github.com...
        </Text>
      </Box>
    );
  }

  if (state.status === 'offline') {
    return (
      <Box flexDirection="column" gap={1}>
        <Text color={theme.primary} bold>
          GITHUB // LIVE TELEMETRY (@{profile.githubUsername})
        </Text>
        <Box
          borderStyle="round"
          borderColor={theme.danger}
          paddingX={1}
          flexDirection="column"
        >
          <Text color={theme.danger} bold>
            Currently offline — {state.reason}
          </Text>
          <Text color={theme.text}>
            Visit {profile.links.github} directly.
          </Text>
        </Box>
        <Text color={theme.muted}>[r] Retry fetch • [o] Open GitHub in browser</Text>
        {actionMsg && <Text color={theme.success}>✓ {actionMsg}</Text>}
      </Box>
    );
  }

  const { data } = state;

  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between">
        <Text color={theme.primary} bold>
          GITHUB // @{profile.githubUsername}
        </Text>
        <Text color={theme.muted}>[r] Refresh • [o] Open</Text>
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
        <Text color={theme.secondary} bold>
          Recent Repositories:
        </Text>
        {data.repos.slice(0, maxRepos).map((repo) => (
          <Text key={repo.name} color={theme.text} wrap="truncate-end">
            • <Text color={theme.primary}>{repo.name}</Text> — ★ {repo.stars} (
            {repo.language ?? 'Docs'}
            {repo.fork ? ', fork' : ''})
          </Text>
        ))}
      </Box>

      {actionMsg && <Text color={theme.success}>✓ {actionMsg}</Text>}
    </Box>
  );
};
