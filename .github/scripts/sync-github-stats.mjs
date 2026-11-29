import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'Build-with-Akshit';
const TOKEN = process.env.GITHUB_TOKEN;
const OUTPUT_PATH = resolve(process.cwd(), 'github-stats.json');

if (!TOKEN) {
  console.error('Missing GITHUB_TOKEN environment variable.');
  process.exit(1);
}

const headers = {
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${TOKEN}`,
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'zen-folio-stats-sync',
};

const encodedUser = encodeURIComponent(USERNAME);

const [userRes, reposRes] = await Promise.all([
  fetch(`https://api.github.com/users/${encodedUser}`, { headers }),
  fetch(`https://api.github.com/users/${encodedUser}/repos?sort=pushed&per_page=30`, { headers }),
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

const repos = (Array.isArray(reposJson) ? reposJson : [])
  .filter((r) => r && !r.fork && !r.archived && !r.private)
  .slice(0, 4)
  .map((r) => ({
    name: String(r.name ?? ''),
    stars: typeof r.stargazers_count === 'number' ? r.stargazers_count : 0,
    language: typeof r.language === 'string' ? r.language : null,
  }))
  .filter((r) => r.name.length > 0);

const snapshot = {
  schemaVersion: 1,
  username: USERNAME,
  updatedAt: new Date().toISOString(),
  publicRepos: typeof userJson.public_repos === 'number' ? userJson.public_repos : 0,
  followers: typeof userJson.followers === 'number' ? userJson.followers : 0,
  following: typeof userJson.following === 'number' ? userJson.following : 0,
  repos,
};

writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
console.log(`Wrote github-stats.json (${repos.length} non-fork repos).`);
