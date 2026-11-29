import open from 'open';
import type {
  Achievement,
  PortfolioLinks,
  ProfileData,
  Project,
  RemotePortfolioPayload,
  SkillGroup,
  SkillItem,
  SkillTag,
} from './types.js';

export const REMOTE_PORTFOLIO_URL =
  'https://raw.githubusercontent.com/Build-with-Akshit/zen-folio/main/portfolio.json';

export const SCHEMA_VERSION = 1;

const VALID_SKILL_TAGS = new Set<SkillTag>([
  'PRIMARY',
  'SHIPPED',
  'ACTIVE',
  'LEARNING',
  'FAMILIAR',
]);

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

export function sanitizeUrl(value: unknown): string | undefined {
  const clean = sanitizeText(value);
  if (!clean) return undefined;

  if (clean.startsWith('mailto:')) {
    const emailPart = clean.slice('mailto:'.length);
    return emailPart.includes('@') ? clean : undefined;
  }

  try {
    const parsed = new URL(encodeURI(decodeURI(clean)));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return clean;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function safeOpenUrl(rawUrl: string): Promise<boolean> {
  const valid = sanitizeUrl(rawUrl);
  if (!valid) return false;

  try {
    const target = valid.startsWith('mailto:') ? valid : encodeURI(decodeURI(valid));
    await open(target);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
    const repoUrl = sanitizeUrl(item.repoUrl);
    if (!id || !name || !tagline || !description || !repoUrl) continue;

    const highlights = Array.isArray(item.highlights)
      ? item.highlights.map(sanitizeText).filter(Boolean)
      : [];
    const stack = Array.isArray(item.stack)
      ? item.stack.map(sanitizeText).filter(Boolean)
      : [];
    const liveUrl = sanitizeUrl(item.liveUrl);

    const languages: Array<{ name: string; percent: number }> = [];
    if (Array.isArray(item.languages)) {
      for (const lang of item.languages) {
        if (!isRecord(lang)) continue;
        const langName = sanitizeText(lang.name);
        const percent = typeof lang.percent === 'number' && Number.isFinite(lang.percent)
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
    const type = sanitizeText(item.type);
    const detail = sanitizeText(item.detail);
    if (!title || !type) continue;

    list.push({
      title,
      date,
      type,
      ...(detail ? { detail } : {}),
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
    const github = sanitizeUrl(payload.links.github);
    const linkedin = sanitizeUrl(payload.links.linkedin);
    const leetcode = sanitizeUrl(payload.links.leetcode);
    const email = sanitizeText(payload.links.email);

    const links: PortfolioLinks = {
      github: github ?? base.links.github,
      linkedin: linkedin ?? base.links.linkedin,
      email: email && email.includes('@') ? email : base.links.email,
      ...(leetcode ?? base.links.leetcode ? { leetcode: leetcode ?? base.links.leetcode } : {}),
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

export async function fetchRemoteProfile(
  base: ProfileData,
  url = REMOTE_PORTFOLIO_URL,
  timeoutMs = 2000
): Promise<ProfileData | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'zen-folio-akshit',
      },
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const data: unknown = await response.json();
    return mergeRemotePayload(base, data);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
