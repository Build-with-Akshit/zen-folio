import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import { validateStatsSnapshotV2 } from './fetch-snapshot.mjs';

const EXPECTED_PACK_FILES = ['LICENSE', 'README.md', 'dist/cli.js', 'package.json'];

function checkForbiddenStrings(label, text) {
  const forbiddenPatterns = [
    { name: 'GitHub PAT prefix', re: /\b(?:ghp_|github_pat_)[A-Za-z0-9_]{8,}/ },
    { name: 'Google API key prefix', re: /\bAIza[0-9A-Za-z\-_]{16,}/ },
    { name: 'PEM private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
    { name: 'Windows user profile path', re: /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"']+/i },
    { name: 'POSIX home path', re: /\/(?:Users|home)\/[A-Za-z0-9._-]+/ },
    { name: 'Local workspace path', re: /d:[\\/]+A-akshit/i },
    { name: 'Internal brain artifact path', re: /\.gemini[\\/]+antigravity[\\/]+brain/i },
    { name: 'Internal tool marker (antigravity)', re: /\bantigravity\b/i },
    { name: 'Internal tool marker (claude)', re: /\bclaude\b/i },
    { name: 'Internal tool marker (anthropic)', re: /\banthropic\b/i },
    { name: 'Internal test marker (verify_all)', re: /verify_all/i },
    { name: 'Internal scratch path', re: /\bscratch\//i },
  ];

  for (const { name, re } of forbiddenPatterns) {
    const match = text.match(re);
    if (match) {
      throw new Error(`Forbidden string in ${label} (${name}): ${match[0]}`);
    }
  }
}

function scanWorkspaceTree(rootDir) {
  const badEntries = [];
  const walk = (dir, relBase) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') {
        continue;
      }
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.name.endsWith('.tgz')) {
        badEntries.push(`tarball leftover: ${rel}`);
      }
      if (/^scratch/i.test(entry.name)) {
        badEntries.push(`scratch file/dir: ${rel}`);
      }
      if (entry.name === '.env' || entry.name.startsWith('.env.')) {
        badEntries.push(`env file present: ${rel}`);
      }
      if (entry.isDirectory()) {
        walk(join(dir, entry.name), rel);
      }
    }
  };
  walk(rootDir, '');
  if (badEntries.length > 0) {
    throw new Error(`Workspace cleanliness failed: ${badEntries.join(', ')}`);
  }
}

export async function runReleaseVerification({
  rootDir = process.cwd(),
  allowPublished = process.argv.includes('--allow-published'),
  skipNpmCheck = process.argv.includes('--skip-npm-check'),
  skipBuild = process.argv.includes('--skip-build'),
  pkgOverride,
} = {}) {
  const pkgPath = resolve(rootDir, 'package.json');
  const pkg = pkgOverride ?? JSON.parse(readFileSync(pkgPath, 'utf8'));

  // 1. TypeScript typecheck
  console.log('[verify:release] 1/8 Running typecheck...');
  execSync('npm run typecheck', { cwd: rootDir, stdio: 'inherit' });

  // 2. Snapshot validation
  console.log('[verify:release] 2/8 Checking .snapshot.json...');
  const snapshotPath = resolve(rootDir, '.snapshot.json');
  if (!existsSync(snapshotPath)) {
    throw new Error('Missing .snapshot.json. Run "npm run fetch:snapshot" first.');
  }
  const snapshotData = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  const snapshotCheck = validateStatsSnapshotV2(snapshotData);
  if (!snapshotCheck.ok) {
    throw new Error(`Invalid .snapshot.json: ${snapshotCheck.reason}`);
  }

  // 3. Production build & snapshot embed verification
  if (!skipBuild) {
    console.log('[verify:release] 3/8 Running production build...');
    execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
  } else {
    console.log('[verify:release] 3/8 Skipping build (--skip-build)...');
  }
  const distCliPath = resolve(rootDir, 'dist/cli.js');
  if (!existsSync(distCliPath)) {
    throw new Error('Missing dist/cli.js after build.');
  }
  const distText = readFileSync(distCliPath, 'utf8');
  if (!distText.startsWith('#!/usr/bin/env node')) {
    throw new Error('dist/cli.js does not start with Node shebang.');
  }
  if (!distText.includes(snapshotData.updatedAt)) {
    throw new Error('dist/cli.js does not contain embedded snapshot updatedAt timestamp.');
  }
  if (distText.includes('GITHUB TELEMETRY')) {
    throw new Error('Legacy "GITHUB TELEMETRY" heading found in dist/cli.js.');
  }

  // 4. npm pack --dry-run strictly 4 files
  console.log('[verify:release] 4/8 Checking npm pack --dry-run file list...');
  const packJsonRaw = execSync('npm pack --dry-run --json', { cwd: rootDir, encoding: 'utf8' });
  const packParsed = JSON.parse(packJsonRaw);
  const packEntry = Array.isArray(packParsed) ? packParsed[0] : packParsed;
  const packedFiles = (packEntry?.files ?? []).map((f) => f.path).sort();
  assert.deepEqual(
    packedFiles,
    EXPECTED_PACK_FILES,
    `npm pack must contain strictly ${JSON.stringify(EXPECTED_PACK_FILES)}, got ${JSON.stringify(packedFiles)}`
  );

  // 5. Forbidden string scan on bundle and README
  console.log('[verify:release] 5/8 Scanning dist/cli.js and README.md for forbidden strings...');
  const readmeText = readFileSync(resolve(rootDir, 'README.md'), 'utf8');
  checkForbiddenStrings('dist/cli.js', distText);
  checkForbiddenStrings('README.md', readmeText);

  // 6. Parity between src/data/profile.ts and portfolio.json
  console.log('[verify:release] 6/8 Checking src/data/profile.ts vs portfolio.json parity...');
  const portfolioJson = JSON.parse(readFileSync(resolve(rootDir, 'portfolio.json'), 'utf8'));
  const compiledProfile = await esbuild.build({
    entryPoints: [resolve(rootDir, 'src/data/profile.ts')],
    write: false,
    bundle: false,
    format: 'esm',
    platform: 'node',
  });
  const code = compiledProfile.outputFiles[0]?.text ?? '';
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  const { PROFILE } = await import(dataUrl);
  assert.equal(PROFILE.role, portfolioJson.profile.role, 'role mismatch');
  assert.equal(PROFILE.college, portfolioJson.profile.college, 'college mismatch');
  assert.equal(PROFILE.status, portfolioJson.profile.status, 'status mismatch');
  assert.deepEqual(PROFILE.specs, portfolioJson.profile.specs, 'specs mismatch');
  assert.deepEqual(PROFILE.links, portfolioJson.links, 'links mismatch');
  assert.deepEqual(PROFILE.skills, portfolioJson.skills, 'skills mismatch');
  assert.deepEqual(PROFILE.projects, portfolioJson.projects, 'projects mismatch');
  assert.deepEqual(PROFILE.achievements, portfolioJson.achievements, 'achievements mismatch');

  // 7. Workspace hygiene check
  console.log('[verify:release] 7/8 Checking workspace hygiene and .gitignore...');
  scanWorkspaceTree(rootDir);
  const gitignoreText = readFileSync(resolve(rootDir, '.gitignore'), 'utf8');
  if (!gitignoreText.includes('.snapshot.json')) {
    throw new Error('.gitignore must include .snapshot.json');
  }

  // 8. npm published version check
  if (!skipNpmCheck) {
    console.log(`[verify:release] 8/8 Checking npm registry for ${pkg.name}@${pkg.version}...`);
    let publishedVersions = [];
    try {
      const out = execSync(`npm view ${pkg.name} versions --json`, {
        cwd: rootDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const parsed = JSON.parse(out);
      publishedVersions = Array.isArray(parsed) ? parsed : [parsed];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('E404')) {
        throw new Error(`Failed to query npm registry for ${pkg.name}: ${msg}`);
      }
    }

    if (publishedVersions.includes(pkg.version)) {
      if (allowPublished) {
        console.log(
          `[verify:release] NOTE: ${pkg.name}@${pkg.version} is already published on npm (--allow-published).`
        );
      } else {
        throw new Error(
          `${pkg.name}@${pkg.version} is already published on npm. Bump package.json version (e.g. npm version minor) before publishing.`
        );
      }
    }
  } else {
    console.log('[verify:release] 8/8 Skipping npm registry check (--skip-npm-check)...');
  }

  console.log('[verify:release] PASS: All release checks succeeded.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runReleaseVerification().catch((err) => {
    console.error(`[verify:release] FAIL: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
