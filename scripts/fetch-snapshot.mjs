import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const STATS_URLS = [
  'https://raw.githubusercontent.com/Build-with-Akshit/zen-folio/stats/github-stats.json',
  'https://cdn.jsdelivr.net/gh/Build-with-Akshit/zen-folio@stats/github-stats.json',
];
const ALLOWED_HOSTS = new Set(['raw.githubusercontent.com', 'cdn.jsdelivr.net']);
const MAX_BYTES = 64 * 1024;
const TIMEOUT_MS = 10_000;
const HEDGE_DELAY_MS = 450;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isAllowedUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function validateStatsSnapshotV2(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'payload must be a JSON object' };
  }
  if (raw.schemaVersion !== 2) {
    return { ok: false, reason: `expected schemaVersion === 2, got ${String(raw.schemaVersion)}` };
  }
  if (typeof raw.username !== 'string' || raw.username.trim().toLowerCase() !== 'build-with-akshit') {
    return { ok: false, reason: 'unexpected username in stats snapshot' };
  }
  if (typeof raw.updatedAt !== 'string' || !Number.isFinite(Date.parse(raw.updatedAt))) {
    return { ok: false, reason: 'invalid updatedAt timestamp' };
  }
  if (Date.parse(raw.updatedAt) > Date.now() + 24 * 60 * 60 * 1000) {
    return { ok: false, reason: 'updatedAt timestamp is unexpectedly in the future' };
  }
  for (const field of ['publicRepos', 'followers', 'following']) {
    const val = raw[field];
    if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0) {
      return { ok: false, reason: `invalid integer field: ${field}` };
    }
  }
  if (!Array.isArray(raw.repos) || raw.repos.length > 4) {
    return { ok: false, reason: 'repos must be an array of at most 4 items' };
  }
  for (const repo of raw.repos) {
    if (
      !repo ||
      typeof repo !== 'object' ||
      typeof repo.name !== 'string' ||
      !repo.name.trim() ||
      typeof repo.stars !== 'number' ||
      !Number.isFinite(repo.stars) ||
      repo.stars < 0
    ) {
      return { ok: false, reason: 'invalid repo entry in snapshot' };
    }
  }
  if (!raw.calendar || typeof raw.calendar !== 'object' || Array.isArray(raw.calendar)) {
    return { ok: false, reason: 'calendar object is required in snapshot' };
  }
  const { totalContributions, weeks } = raw.calendar;
  if (
    typeof totalContributions !== 'number' ||
    !Number.isFinite(totalContributions) ||
    !Number.isInteger(totalContributions) ||
    totalContributions < 0
  ) {
    return { ok: false, reason: 'invalid calendar.totalContributions' };
  }
  if (!Array.isArray(weeks) || weeks.length === 0 || weeks.length > 53) {
    return { ok: false, reason: 'calendar.weeks must contain 1..53 weeks' };
  }
  for (const week of weeks) {
    if (
      !week ||
      typeof week !== 'object' ||
      typeof week.firstDay !== 'string' ||
      !ISO_DATE_RE.test(week.firstDay) ||
      !Array.isArray(week.days) ||
      week.days.length !== 7 ||
      week.days.some((d) => typeof d !== 'number' || !Number.isFinite(d) || !Number.isInteger(d) || d < 0)
    ) {
      return { ok: false, reason: 'invalid week entry in calendar.weeks' };
    }
  }
  return { ok: true };
}

async function fetchJsonCandidate(url, timeoutMs, signal) {
  if (!isAllowedUrl(url)) {
    return { ok: false, reason: 'disallowed URL' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const response = await fetch(url, {
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'zen-folio-akshit-release-build',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, reason: `HTTP ${response.status}` };
    }
    if (response.url && !isAllowedUrl(response.url)) {
      return { ok: false, reason: 'disallowed final URL' };
    }
    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_BYTES) {
      return { ok: false, reason: 'response exceeds 64 KB limit' };
    }
    const buf = await response.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return { ok: false, reason: 'response body exceeds 64 KB limit' };
    }
    const parsed = JSON.parse(new TextDecoder().decode(buf));
    const check = validateStatsSnapshotV2(parsed);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    return {
      ok: true,
      url,
      source: url.includes('cdn.jsdelivr.net') ? 'mirror' : 'raw',
      data: parsed,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: message };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchHedgedSnapshot(urls = STATS_URLS, totalTimeoutMs = TIMEOUT_MS) {
  const [primaryUrl, mirrorUrl] = urls;
  if (!primaryUrl) {
    throw new Error('No snapshot URLs configured');
  }
  if (!mirrorUrl) {
    const single = await fetchJsonCandidate(primaryUrl, totalTimeoutMs);
    if (!single.ok) throw new Error(`Snapshot fetch failed (${primaryUrl}): ${single.reason}`);
    return single;
  }

  const deadline = Date.now() + totalTimeoutMs;
  const hedgeDelay = Math.min(HEDGE_DELAY_MS, Math.max(25, Math.floor(totalTimeoutMs * 0.35)));
  const primaryAbort = new AbortController();
  const mirrorAbort = new AbortController();

  return new Promise((resolve, reject) => {
    let settled = false;
    let mirrorStarted = false;
    let primaryDone = false;
    let mirrorDone = false;
    let primaryError = 'unknown';
    let mirrorError = 'not started';
    let hedgeTimer = null;

    const finishSuccess = (winner) => {
      if (settled) return;
      settled = true;
      if (hedgeTimer) clearTimeout(hedgeTimer);
      primaryAbort.abort();
      mirrorAbort.abort();
      resolve(winner);
    };

    const maybeReject = () => {
      if (settled) return;
      if (primaryDone && mirrorStarted && mirrorDone) {
        settled = true;
        if (hedgeTimer) clearTimeout(hedgeTimer);
        reject(new Error(`Snapshot fetch failed (raw: ${primaryError}; mirror: ${mirrorError})`));
      }
    };

    const startMirror = () => {
      if (mirrorStarted || settled) return;
      mirrorStarted = true;
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        mirrorDone = true;
        mirrorError = 'timeout';
        maybeReject();
        return;
      }
      void fetchJsonCandidate(mirrorUrl, remaining, mirrorAbort.signal).then((res) => {
        mirrorDone = true;
        if (res.ok) {
          finishSuccess(res);
          return;
        }
        mirrorError = res.reason;
        maybeReject();
      });
    };

    hedgeTimer = setTimeout(startMirror, hedgeDelay);

    void fetchJsonCandidate(primaryUrl, totalTimeoutMs, primaryAbort.signal).then((res) => {
      primaryDone = true;
      if (res.ok) {
        finishSuccess(res);
        return;
      }
      primaryError = res.reason;
      if (!mirrorStarted) {
        if (hedgeTimer) clearTimeout(hedgeTimer);
        startMirror();
        return;
      }
      maybeReject();
    });
  });
}

export async function runFetchSnapshot(outputPath = resolve(process.cwd(), '.snapshot.json')) {
  const winner = await fetchHedgedSnapshot();
  writeFileSync(outputPath, `${JSON.stringify(winner.data, null, 2)}\n`, 'utf8');
  console.log(
    `[snapshot] Saved validated v2 snapshot from ${winner.source} (updatedAt: ${winner.data.updatedAt}, weeks: ${winner.data.calendar.weeks.length}) -> ${outputPath}`
  );
  return winner;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runFetchSnapshot().catch((err) => {
    console.error(`[snapshot] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
