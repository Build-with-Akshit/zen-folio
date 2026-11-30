import open from 'open';
import type {
  Achievement,
  GitHubCalendar,
  GitHubCalendarWeek,
  GitHubRepoSummary,
  GitHubStatsSnapshot,
  PortfolioLinks,
  ProfileData,
  Project,
  RemoteDataSource,
  RemotePortfolioPayload,
  SkillGroup,
  SkillItem,
  SkillTag,
} from './types.js';

export const REMOTE_REPO = 'Build-with-Akshit/zen-folio';
export const REMOTE_BRANCH = 'master';
export const REMOTE_STATS_BRANCH = 'stats';
export const REMOTE_PORTFOLIO_URL = `https://raw.githubusercontent.com/${REMOTE_REPO}/${REMOTE_BRANCH}/portfolio.json`;
export const REMOTE_PORTFOLIO_CDN_URL = `https://cdn.jsdelivr.net/gh/${REMOTE_REPO}@${REMOTE_BRANCH}/portfolio.json`;
export const REMOTE_GITHUB_STATS_URL = `https://raw.githubusercontent.com/${REMOTE_REPO}/${REMOTE_STATS_BRANCH}/github-stats.json`;
export const REMOTE_GITHUB_STATS_CDN_URL = `https://cdn.jsdelivr.net/gh/${REMOTE_REPO}@${REMOTE_STATS_BRANCH}/github-stats.json`;

export const ALLOWED_FETCH_HOSTS = new Set([
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
]);

export const SCHEMA_VERSION = 1;
export const SUPPORTED_SCHEMAS = [1, 2] as const;
export const MAX_REMOTE_BYTES = 64 * 1024;
const REPO_NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STAT_COUNT = 10_000_000;
const MAX_CALENDAR_TOTAL = 100_000;
const MAX_CALENDAR_WEEKS = 53;
const MAX_DAY_CONTRIBUTIONS = 1000;

const VALID_SKILL_TAGS = new Set<SkillTag>(['SHIPPED']);

// Strip ANSI CSI/OSC/ESC sequences and C0/C1 control characters to prevent terminal injection.
export function sanitizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b[@-Z\\-_]/g, '')
    .replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeHttpsUrl(value: unknown): string | undefined {
  const clean = sanitizeText(value);
  if (!clean) return undefined;

  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:') {
      return clean;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeEmail(value: unknown): string | undefined {
  const clean = sanitizeText(value);
  if (!clean) return undefined;
  return /^[^\s@/:\\]+@[^\s@/:\\]+\.[^\s@/:\\]+$/.test(clean) ? clean : undefined;
}

const ALLOWED_OPEN_HOSTS = new Set([
  'github.com',
  'www.linkedin.com',
  'linkedin.com',
  'leetcode.com',
  'www.leetcode.com',
  'dropthing.cv',
  'www.dropthing.cv',
  'drive.google.com',
]);

export function isAllowedOpenHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_OPEN_HOSTS.has(host)) return true;
  return /^[a-z0-9-]+\.vercel\.app$/.test(host);
}

export function getAllowedOpenHost(value: unknown): string | undefined {
  const valid = sanitizeHttpsUrl(value);
  if (!valid) return undefined;

  try {
    const parsed = new URL(valid);
    return isAllowedOpenHost(parsed.hostname) ? parsed.hostname : undefined;
  } catch {
    return undefined;
  }
}

export async function safeOpenUrl(rawUrl: string): Promise<boolean> {
  const valid = sanitizeHttpsUrl(rawUrl);
  if (!valid) return false;
  if (!getAllowedOpenHost(valid)) return false;

  try {
    // new URL().href percent-encodes non-ASCII paths such as Devanagari safely for Windows/macOS/Linux.
    await open(new URL(valid).href);
    return true;
  } catch {
    return false;
  }
}

export async function safeOpenEmail(rawEmail: string): Promise<boolean> {
  const valid = sanitizeEmail(rawEmail);
  if (!valid) return false;

  try {
    await open(`mailto:${valid}`);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_STAT_COUNT
  );
}

function parseSkills(raw: unknown): SkillGroup[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const groups: SkillGroup[] = [];

  for (const group of raw) {
    if (!isRecord(group)) continue;
    const category = sanitizeText(group.category);
    if (!category || !Array.isArray(group.items)) continue;

    const items: SkillItem[] = [];
    for (const item of group.items) {
      if (!isRecord(item)) continue;
      const name = sanitizeText(item.name);
      const tag = sanitizeText(item.tag) as SkillTag;
      const context = sanitizeText(item.context);
      if (!name || !context || !VALID_SKILL_TAGS.has(tag)) continue;
      items.push({ name, tag, context });
    }

    if (items.length > 0) {
      groups.push({ category, items });
    }
  }

  return groups.length > 0 ? groups : undefined;
}

function parseProjects(raw: unknown): Project[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const projects: Project[] = [];

  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = sanitizeText(item.id);
    const name = sanitizeText(item.name);
    const tagline = sanitizeText(item.tagline);
    const description = sanitizeText(item.description);
    const repoUrl = sanitizeHttpsUrl(item.repoUrl);
    if (!id || !name || !tagline || !description || !repoUrl) continue;

    const highlights = Array.isArray(item.highlights)
      ? item.highlights.map(sanitizeText).filter(Boolean)
      : [];
    const stack = Array.isArray(item.stack)
      ? item.stack.map(sanitizeText).filter(Boolean)
      : [];
    const liveUrl = sanitizeHttpsUrl(item.liveUrl);

    const languages: Array<{ name: string; percent: number }> = [];
    if (Array.isArray(item.languages)) {
      for (const lang of item.languages) {
        if (!isRecord(lang)) continue;
        const langName = sanitizeText(lang.name);
        const percent =
          typeof lang.percent === 'number' && Number.isFinite(lang.percent)
            ? Math.max(0, Math.min(100, Math.round(lang.percent)))
            : null;
        if (langName && percent !== null) {
          languages.push({ name: langName, percent });
        }
      }
    }

    projects.push({
      id,
      name,
      tagline,
      description,
      highlights,
      stack,
      repoUrl,
      ...(liveUrl ? { liveUrl } : {}),
      ...(languages.length > 0 ? { languages } : {}),
    });
  }

  return projects.length > 0 ? projects : undefined;
}

function parseAchievements(raw: unknown): Achievement[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: Achievement[] = [];

  for (const item of raw) {
    if (!isRecord(item)) continue;
    const title = sanitizeText(item.title);
    const date = sanitizeText(item.date);
    const detail = sanitizeText(item.detail);
    const url = sanitizeHttpsUrl(item.url);
    if (!title) continue;

    list.push({
      title,
      date,
      ...(detail ? { detail } : {}),
      ...(url ? { url } : {}),
    });
  }

  return list.length > 0 ? list : undefined;
}

function parseSpecs(raw: unknown): Array<[string, string]> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const specs: Array<[string, string]> = [];

  for (const pair of raw) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const key = sanitizeText(pair[0]);
    const val = sanitizeText(pair[1]);
    if (key && val) specs.push([key, val]);
  }

  return specs.length > 0 ? specs : undefined;
}

export function mergeRemotePayload(base: ProfileData, raw: unknown): ProfileData | null {
  if (!isRecord(raw) || raw.schemaVersion !== SCHEMA_VERSION) {
    return null;
  }

  const payload = raw as unknown as RemotePortfolioPayload;
  const next: ProfileData = {
    ...base,
    links: { ...base.links },
  };

  if (typeof payload.updatedAt === 'string') {
    const updatedAt = sanitizeText(payload.updatedAt);
    if (updatedAt && !Number.isNaN(Date.parse(updatedAt))) {
      next.updatedAt = updatedAt;
    }
  }

  if (isRecord(payload.profile)) {
    const role = sanitizeText(payload.profile.role);
    const college = sanitizeText(payload.profile.college);
    const status = sanitizeText(payload.profile.status);
    const specs = parseSpecs(payload.profile.specs);

    if (role) next.role = role;
    if (college) next.college = college;
    if (status) next.status = status;
    if (specs) next.specs = specs;
  }

  if (isRecord(payload.links)) {
    const github = sanitizeHttpsUrl(payload.links.github);
    const linkedin = sanitizeHttpsUrl(payload.links.linkedin);
    const leetcode = sanitizeHttpsUrl(payload.links.leetcode);
    const certificates = sanitizeHttpsUrl(payload.links.certificates);
    const email = sanitizeEmail(payload.links.email);

    const links: PortfolioLinks = {
      github: github ?? base.links.github,
      linkedin: linkedin ?? base.links.linkedin,
      email: email ?? base.links.email,
      ...(leetcode ?? base.links.leetcode ? { leetcode: leetcode ?? base.links.leetcode } : {}),
      ...(certificates ?? base.links.certificates
        ? { certificates: certificates ?? base.links.certificates }
        : {}),
    };
    next.links = links;
  }

  const skills = parseSkills(payload.skills);
  if (skills) next.skills = skills;

  const projects = parseProjects(payload.projects);
  if (projects) next.projects = projects;

  const achievements = parseAchievements(payload.achievements);
  if (achievements) next.achievements = achievements;

  return next;
}

function isValidIsoDateOnly(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidPastTimestamp(rawValue: unknown): string | undefined {
  if (typeof rawValue !== 'string') return undefined;
  const clean = sanitizeText(rawValue);
  if (!clean) return undefined;
  const ts = Date.parse(clean);
  if (Number.isNaN(ts) || ts > Date.now()) return undefined;
  return clean;
}

export function parseGitHubCalendar(raw: unknown): GitHubCalendar | null {
  if (!isRecord(raw)) return null;

  const total = raw.totalContributions;
  if (
    typeof total !== 'number' ||
    !Number.isInteger(total) ||
    total < 0 ||
    total > MAX_CALENDAR_TOTAL
  ) {
    return null;
  }

  if (!Array.isArray(raw.weeks)) return null;
  const rawWeeks =
    raw.weeks.length > MAX_CALENDAR_WEEKS ? raw.weeks.slice(-MAX_CALENDAR_WEEKS) : raw.weeks;

  const weeks: GitHubCalendarWeek[] = [];
  for (const item of rawWeeks) {
    if (!isRecord(item)) return null;
    const firstDay = sanitizeText(item.firstDay);
    if (!firstDay || !isValidIsoDateOnly(firstDay)) return null;

    if (!Array.isArray(item.days) || item.days.length !== 7) return null;
    const days: number[] = [];
    for (const dayCount of item.days) {
      if (
        typeof dayCount !== 'number' ||
        !Number.isInteger(dayCount) ||
        dayCount < 0 ||
        dayCount > MAX_DAY_CONTRIBUTIONS
      ) {
        return null;
      }
      days.push(dayCount);
    }

    weeks.push({
      firstDay,
      days: days as [number, number, number, number, number, number, number],
    });
  }

  return {
    totalContributions: total,
    weeks,
  };
}

function parseBaseGitHubStats(
  raw: Record<string, unknown>,
  expectedUsername: string,
  schemaVersion: number
): GitHubStatsSnapshot | null {
  const username = sanitizeText(raw.username);
  if (!username || username.toLowerCase() !== expectedUsername.toLowerCase()) {
    return null;
  }

  const updatedAt = sanitizeText(raw.updatedAt);
  if (!updatedAt || Number.isNaN(Date.parse(updatedAt))) {
    return null;
  }

  if (
    !isNonNegInt(raw.publicRepos) ||
    !isNonNegInt(raw.followers) ||
    !isNonNegInt(raw.following) ||
    !Array.isArray(raw.repos)
  ) {
    return null;
  }

  const repos: GitHubRepoSummary[] = [];
  for (const item of raw.repos) {
    if (!isRecord(item)) continue;
    if (item.fork === true || item.archived === true || item.private === true) continue;
    const name = sanitizeText(item.name);
    if (!name || !REPO_NAME_RE.test(name)) continue;
    const stars = isNonNegInt(item.stars) ? item.stars : 0;
    const language = item.language ? sanitizeText(item.language) || null : null;
    const rawPushedAt = typeof item.pushedAt === 'string' ? sanitizeText(item.pushedAt) : '';
    const pushedAt = rawPushedAt && !Number.isNaN(Date.parse(rawPushedAt)) ? rawPushedAt : undefined;
    repos.push({
      name,
      stars,
      language,
      ...(pushedAt ? { pushedAt } : {}),
    });
    if (repos.length >= 4) break;
  }

  return {
    schemaVersion,
    username,
    updatedAt,
    publicRepos: raw.publicRepos,
    followers: raw.followers,
    following: raw.following,
    repos,
  };
}

export function parseGitHubStatsSnapshotV2(
  raw: unknown,
  expectedUsername: string
): GitHubStatsSnapshot | null {
  if (!isRecord(raw) || raw.schemaVersion !== 2) {
    return null;
  }

  const base = parseBaseGitHubStats(raw, expectedUsername, 2);
  if (!base) return null;

  const createdAt = isValidPastTimestamp(raw.createdAt);

  let calendar: GitHubCalendar | undefined;
  if (raw.calendar !== undefined && raw.calendar !== null) {
    const parsedCalendar = parseGitHubCalendar(raw.calendar);
    if (!parsedCalendar) return null;
    calendar = parsedCalendar;
  }

  return {
    ...base,
    ...(createdAt ? { createdAt } : {}),
    ...(calendar ? { calendar } : {}),
  };
}

export function parseGitHubStatsSnapshot(
  raw: unknown,
  expectedUsername: string
): GitHubStatsSnapshot | null {
  if (
    !isRecord(raw) ||
    typeof raw.schemaVersion !== 'number' ||
    !(SUPPORTED_SCHEMAS as readonly number[]).includes(raw.schemaVersion)
  ) {
    return null;
  }

  if (raw.schemaVersion === 2) {
    return parseGitHubStatsSnapshotV2(raw, expectedUsername);
  }

  return parseBaseGitHubStats(raw, expectedUsername, SCHEMA_VERSION);
}

async function readResponseWithLimit(
  response: Response,
  maxBytes: number
): Promise<string | null> {
  const contentLength = response.headers.get('content-length');
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return null;
    }
  }

  if (!response.body) {
    const buf = await response.arrayBuffer();
    if (buf.byteLength > maxBytes) return null;
    return new TextDecoder().decode(buf);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(merged);
}

export function isAllowedFetchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      ALLOWED_FETCH_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function classifyFetchSource(url: string): RemoteDataSource {
  try {
    return new URL(url).hostname.toLowerCase() === 'cdn.jsdelivr.net' ? 'mirror' : 'raw';
  } catch {
    return 'raw';
  }
}

async function fetchJsonWithLimit(
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<unknown | null> {
  if (externalSignal?.aborted || !isAllowedFetchUrl(url)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort, { once: true });

  try {
    const response = await fetch(url, {
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'zen-folio-akshit',
      },
      signal: controller.signal,
    });

    if (!response.ok) return null;
    if (response.url && !isAllowedFetchUrl(response.url)) return null;
    const text = await readResponseWithLimit(response, MAX_REMOTE_BYTES);
    if (text === null) return null;

    return JSON.parse(text) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

export interface SequentialFetchResult<T> {
  data: T;
  source: RemoteDataSource;
}

async function fetchSequentialValid<T>(
  urls: string[],
  firstAttemptTimeoutMs: number,
  totalTimeoutMs: number,
  validate: (raw: unknown) => T | null,
  externalSignal?: AbortSignal
): Promise<SequentialFetchResult<T> | null> {
  if (externalSignal?.aborted || urls.length === 0) return null;

  const deadline = Date.now() + totalTimeoutMs;

  for (let i = 0; i < urls.length; i++) {
    if (externalSignal?.aborted) return null;
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;

    const targetUrl = urls[i]!;
    const attemptTimeout = i === 0 ? Math.min(firstAttemptTimeoutMs, remaining) : remaining;
    const raw = await fetchJsonWithLimit(targetUrl, attemptTimeout, externalSignal);
    if (raw === null) continue;

    const parsed = validate(raw);
    if (parsed !== null) {
      return {
        data: parsed,
        source: classifyFetchSource(targetUrl),
      };
    }
  }

  return null;
}

export async function fetchRemoteProfile(
  base: ProfileData,
  urlOrList?: string | string[],
  totalTimeoutMs = 2000,
  externalSignal?: AbortSignal
): Promise<SequentialFetchResult<ProfileData> | null> {
  const urls = Array.isArray(urlOrList)
    ? urlOrList
    : urlOrList
      ? [urlOrList]
      : [REMOTE_PORTFOLIO_URL, REMOTE_PORTFOLIO_CDN_URL];
  // Give raw ~1.3s inside the 2s boot budget (or 65% of smaller budgets) before jsDelivr fallback.
  const firstTimeout =
    urls.length > 1 ? Math.min(1300, Math.floor(totalTimeoutMs * 0.65)) : totalTimeoutMs;
  return fetchSequentialValid(
    urls,
    firstTimeout,
    totalTimeoutMs,
    (raw) => mergeRemotePayload(base, raw),
    externalSignal
  );
}

export async function fetchRemoteGitHubStats(
  expectedUsername: string,
  urlOrList?: string | string[],
  totalTimeoutMs = 8000,
  externalSignal?: AbortSignal
): Promise<SequentialFetchResult<GitHubStatsSnapshot> | null> {
  const urls = Array.isArray(urlOrList)
    ? urlOrList
    : urlOrList
      ? [urlOrList]
      : [REMOTE_GITHUB_STATS_URL, REMOTE_GITHUB_STATS_CDN_URL];
  // Try raw for ~2s first; leave generous budget for jsDelivr mirror on throttled ISPs.
  const firstTimeout =
    urls.length > 1 ? Math.min(2000, Math.floor(totalTimeoutMs * 0.4)) : totalTimeoutMs;
  return fetchSequentialValid(
    urls,
    firstTimeout,
    totalTimeoutMs,
    (raw) => parseGitHubStatsSnapshot(raw, expectedUsername),
    externalSignal
  );
}
