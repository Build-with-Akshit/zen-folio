import { parseGitHubStatsSnapshot } from '../remote.js';
import type { GitHubStatsSnapshot } from '../types.js';

declare const __BUNDLED_GITHUB_SNAPSHOT__: unknown;

/**
 * Returns the build-time embedded GitHub stats snapshot when present and valid.
 */
export function getBundledGitHubSnapshot(expectedUsername: string): GitHubStatsSnapshot | null {
  if (process.env.ZEN_FOLIO_NO_SNAPSHOT === '1') {
    return null;
  }

  const raw =
    typeof __BUNDLED_GITHUB_SNAPSHOT__ !== 'undefined' ? __BUNDLED_GITHUB_SNAPSHOT__ : null;
  if (raw === null || raw === undefined) {
    return null;
  }

  return parseGitHubStatsSnapshot(raw, expectedUsername);
}
