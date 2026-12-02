import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'Build-with-Akshit';
const FEATURED_REPOS = ['zen-folio', 'DropThing', 'ip-map-counter', 'Build-with-Akshit'];
const GITHUB_TOKEN = process.env.GITHUB_TOKEN?.trim() || '';
const GH_PAT = process.env.GH_PAT?.trim() || '';
const REST_TOKEN = GITHUB_TOKEN || GH_PAT;
const GRAPHQL_TOKEN = GH_PAT || GITHUB_TOKEN;
const OUTPUT_PATH = resolve(process.cwd(), 'github-stats.json');

if (!REST_TOKEN) {
  console.error('Missing GITHUB_TOKEN environment variable.');
  process.exit(1);
}

const buildHeaders = (token) => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'zen-folio-stats-sync',
});

const encodedUser = encodeURIComponent(USERNAME);
const restHeaders = buildHeaders(REST_TOKEN);

const [userRes, reposRes] = await Promise.all([
  fetch(`https://api.github.com/users/${encodedUser}`, { headers: restHeaders }),
  fetch(`https://api.github.com/users/${encodedUser}/repos?sort=pushed&per_page=100`, {
    headers: restHeaders,
  }),
]);

if (!userRes.ok) {
  console.error(`Failed to fetch user profile: HTTP ${userRes.status}`);
  process.exit(1);
}

if (!reposRes.ok) {
  console.error(`Failed to fetch user repos: HTTP ${reposRes.status}`);
  process.exit(1);
}

const userJson = await userRes.json();
const reposJson = await reposRes.json();

const featuredSet = new Set(FEATURED_REPOS.map((name) => name.toLowerCase()));

const repos = (Array.isArray(reposJson) ? reposJson : [])
  .filter((r) => r && !r.fork && !r.archived && !r.private && featuredSet.has(String(r.name ?? '').toLowerCase()))
  .sort((a, b) => (Date.parse(b.pushed_at ?? '') || 0) - (Date.parse(a.pushed_at ?? '') || 0))
  .slice(0, 4)
  .map((r) => {
    const pushedAt =
      typeof r.pushed_at === 'string' && !Number.isNaN(Date.parse(r.pushed_at))
        ? r.pushed_at
        : undefined;
    return {
      name: String(r.name ?? ''),
      stars: typeof r.stargazers_count === 'number' ? r.stargazers_count : 0,
      language: typeof r.language === 'string' ? r.language : null,
      ...(pushedAt ? { pushedAt } : {}),
    };
  })
  .filter((r) => r.name.length > 0);

const CONTRIBUTION_QUERY = `
  query ($login: String!) {
    user(login: $login) {
      createdAt
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            firstDay
            contributionDays {
              contributionCount
              date
              weekday
            }
          }
        }
      }
    }
  }
`;

function normalizeCalendar(rawCalendar) {
  if (!rawCalendar || !Array.isArray(rawCalendar.weeks)) return null;
  const totalContributions = rawCalendar.totalContributions;
  if (
    typeof totalContributions !== 'number' ||
    !Number.isInteger(totalContributions) ||
    totalContributions < 0
  ) {
    return null;
  }

  const weeks = rawCalendar.weeks
    .slice(-53)
    .map((week) => {
      const days = [0, 0, 0, 0, 0, 0, 0];
      const contribDays = Array.isArray(week?.contributionDays) ? week.contributionDays : [];
      for (const day of contribDays) {
        let wd = day?.weekday;
        if (!Number.isInteger(wd) && typeof day?.date === 'string') {
          const parsed = new Date(`${day.date}T00:00:00Z`);
          if (!Number.isNaN(parsed.getTime())) {
            wd = parsed.getUTCDay();
          }
        }
        const count = day?.contributionCount;
        if (
          Number.isInteger(wd) &&
          wd >= 0 &&
          wd <= 6 &&
          typeof count === 'number' &&
          Number.isInteger(count) &&
          count >= 0
        ) {
          days[wd] = Math.min(1000, count);
        }
      }

      const rawFirstDay =
        typeof week?.firstDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(week.firstDay)
          ? week.firstDay
          : typeof contribDays[0]?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(contribDays[0].date)
            ? contribDays[0].date
            : '';

      if (!rawFirstDay) return null;
      return { firstDay: rawFirstDay, days };
    })
    .filter(Boolean);

  return { totalContributions, weeks };
}

async function fetchGraphQLProfile() {
  if (!GRAPHQL_TOKEN) return null;
  try {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        ...buildHeaders(GRAPHQL_TOKEN),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: CONTRIBUTION_QUERY,
        variables: { login: USERNAME },
      }),
    });

    if (!res.ok) {
      console.warn(`GraphQL query returned HTTP ${res.status}; falling back to schemaVersion 1.`);
      return null;
    }

    const json = await res.json();
    if (Array.isArray(json?.errors) && json.errors.length > 0) {
      const firstMsg = String(json.errors[0]?.message ?? 'unknown GraphQL error');
      console.warn(`GraphQL returned error (${firstMsg}); falling back to schemaVersion 1.`);
      return null;
    }

    const user = json?.data?.user;
    const calendar = normalizeCalendar(user?.contributionsCollection?.contributionCalendar);
    if (!calendar) {
      console.warn('GraphQL response missing contributionCalendar; falling back to schemaVersion 1.');
      return null;
    }

    const rawCreatedAt = user?.createdAt ?? userJson?.created_at;
    const createdAt =
      typeof rawCreatedAt === 'string' && !Number.isNaN(Date.parse(rawCreatedAt))
        ? rawCreatedAt
        : undefined;

    return { createdAt, calendar };
  } catch (err) {
    console.warn(`GraphQL request failed (${err instanceof Error ? err.message : String(err)}); falling back to schemaVersion 1.`);
    return null;
  }
}

const gqlData = await fetchGraphQLProfile();
const updatedAt = new Date().toISOString();

const baseStats = {
  username: USERNAME,
  updatedAt,
  publicRepos: typeof userJson.public_repos === 'number' ? userJson.public_repos : 0,
  followers: typeof userJson.followers === 'number' ? userJson.followers : 0,
  following: typeof userJson.following === 'number' ? userJson.following : 0,
};

const snapshot = gqlData
  ? {
      schemaVersion: 2,
      ...baseStats,
      ...(gqlData.createdAt ? { createdAt: gqlData.createdAt } : {}),
      repos,
      calendar: gqlData.calendar,
    }
  : {
      schemaVersion: 1,
      ...baseStats,
      repos: repos.map(({ pushedAt: _pushedAt, ...v1Repo }) => v1Repo),
    };

writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
console.log(
  `Wrote github-stats.json (schemaVersion=${snapshot.schemaVersion}, repos=${snapshot.repos.length}` +
    (gqlData ? `, weeks=${gqlData.calendar.weeks.length}, total=${gqlData.calendar.totalContributions}` : '') +
    ').'
);
