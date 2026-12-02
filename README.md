# @zen-folio/akshit

Full-screen interactive terminal portfolio of Akshit.

```bash
npx @zen-folio/akshit
```

## CLI Options

| Flag | Description |
|---|---|
| `--cyber-zen` | Default cyan/mint palette |
| `--matrix` | Green terminal palette |
| `--breach` | Red-team crimson palette |
| `--no-boot` | Skip startup boot sequence |
| `--no-anim` | Disable Overview animations and live uptime ticker |
| `--no-mouse` | Disable SGR mouse reporting (use if wheel events appear as literal characters in your terminal) |
| `--no-glow` | Disable the Home banner glow halo background (keeps gradient + rim cleanly) |
| `-v, --version` | Print package version |
| `-h, --help` | Show CLI usage |

## Controls

| Key | Action |
|---|---|
| `↑`/`↓`, `j`/`k`, `1`–`5`, `Tab` | Switch tabs in `NAVIGATION` (`Home`, `Skills`, `Projects`, `Milestones`, `Shell`) |
| `Enter`, `→`, `l` | Focus active pane (`l` opens LinkedIn on Home; focuses active pane on Skills/Projects/Milestones/Shell) |
| `Esc`, `←` | Return focus from active pane to `NAVIGATION` (or step left across the heatmap) |
| `g`, `l`, `c`, `m` (on `Home`) | Open GitHub, LinkedIn, LeetCode, or Email in your browser / mail client cleanly with zero raw URL clutter |
| `←`/`→`/`↑`/`↓` (in `Home`) | Move contribution heatmap cursor (`Tab` switches between heatmap and Build Index) |
| `Enter` / `o` (in `Home` Build Index) | Jump to matching project details (`Enter`) or open GitHub repository (`o`) |
| `r` (in `Home`) | Refresh GitHub telemetry snapshot (bypass 5-minute session cache) |
| `i` (on `Home` compact view) | Toggle compact spec details on small terminals |
| `↑`/`↓`, `j`/`k` (in `Skills`) | Highlight a skill and update the live Inspector; press `1`/`2`/`3` (or `Enter` for single-project skills) to jump into `[3] Projects` |
| `↑`/`↓`, `j`/`k` (in `Projects`) | Browse projects (`DropThing`, `GitHub Profile APIs`, `IP Map Counter`) |
| `Enter` / `o` (in `Projects`) | Open selected project GitHub repository |
| `l` (in `Projects`) | Open selected project deployed live link |
| `↑`/`↓`, `j`/`k` (in `Milestones`) | Browse certifications & inspect attached certificate links (`Enter`/`o` opens selected certificate, `f` opens full Drive folder) |
| `t` | Cycle active theme live |
| `/` | Jump directly into Mini-Shell input mode |
| `q`, `Ctrl+C` | Exit and restore original terminal screen and cursor |
| Mouse wheel / `PgUp` / `PgDn` (in Shell) | Scroll shell history (`▲ N lines above` indicator); typing any key jumps back to bottom. Use `Shift+drag` to select text. Pass `--no-mouse` if wheel events appear as literal characters. |

### Mini-Shell Commands

- `help`, `whoami`, `links`, `skills`, `projects`, `achievements`, `neofetch`, `diag`
- `open <github|linkedin|leetcode|email|dropthing|ip-map|profile-apis>`
- `theme [cyber-zen|matrix|breach]`
- `sudo hire akshit`
- `clear`, `exit` (`Tab` completes commands, `↑`/`↓` recalls history, `Ctrl+L` clears screen)

## Live Data Updates (`portfolio.json`)

On launch, the CLI completes its fixed `~1.2s` boot without blocking on the network and fetches [`portfolio.json`](https://raw.githubusercontent.com/Build-with-Akshit/zen-folio/master/portfolio.json) from the `master` branch of `Build-with-Akshit/zen-folio` in the background (`6s` budget):

- **Hedged CDN fallback:** tries `raw.githubusercontent.com` first and starts `cdn.jsdelivr.net` (`mirror`) in parallel if `raw` has not answered within `450ms` (or immediately on an early `raw` error). If `mirror` finishes first, it renders right away while giving `raw` up to `1.5s` grace to quietly swap in a strictly newer `updatedAt` payload.
- **Timestamps & caching note:** `portfolio.json` supports an optional ISO `updatedAt` field shown in the boot log and `[1] Home` status badge (`[data: raw • YYYY-MM-DD]` or `[data: mirror • YYYY-MM-DD]`). When `cdn.jsdelivr.net` is used, branch files can remain cached at the CDN edge for up to ~12 hours (`s-maxage=43200`).
- **Offline fallback:** bundled data in `src/data/profile.ts` (`[data: bundled]`) is used immediately on boot and retained automatically when both hosts fail or fail schema validation.
- **Guards applied to remote JSON:** strict fetch host allowlist (`raw.githubusercontent.com`, `cdn.jsdelivr.net`), `redirect: 'error'` + final URL host check, `schemaVersion === 1` validation, `64 KB` response byte limit, ANSI escape and control-character stripping, `https://` URL enforcement (`mailto:` restricted to email), and `[SHIPPED]` skill tag validation.
- `package.json` uses `"files": ["dist"]`, so `portfolio.json`, `github-stats.json`, `.snapshot.json`, `scripts/`, `.github/`, and `src/` stay out of the published npm package.

## Overview & GitHub Telemetry (`github-stats.json`)

`[1] Home` merges Akshit's identity console with GitHub activity without hitting GitHub's unauthenticated `60 req/hr` per-IP limit or shipping any token inside the npm package:

- [`.github/workflows/sync-github-stats.yml`](https://github.com/Build-with-Akshit/zen-folio/blob/master/.github/workflows/sync-github-stats.yml) runs on GitHub Actions every 6 hours (with `concurrency` protection and manual `workflow_dispatch`), force-pushing a single-commit snapshot (`github-stats.json`) onto the orphan `stats` branch.
- **Schema v2 & v1 compatibility:** when configured with `GH_PAT` (`read:user`), the Action queries GraphQL `contributionCalendar` + `createdAt` alongside REST repo `pushed_at` timestamps and emits `schemaVersion: 2`. If GraphQL is unavailable or unconfigured, it degrades cleanly to `schemaVersion: 1` (identity + repo list without heatmap or uptime).
- **Hedged fetch, background sync & build-time snapshot:** on startup, `[1] Home` renders its full two-column frame immediately (syncing contribution dot-grid + `FEATURED WORK`) while running `fetchRemoteGitHubStats()` (`raw.githubusercontent.com` hedged at `450ms` with `cdn.jsdelivr.net` within `7.5s`, plus one automatic retry after `3s` and manual `[r]` retry). Releases also embed a validated `schemaVersion: 2` snapshot during `prepublishOnly`: when live fetch is offline, the bundled snapshot renders with `offline · snapshot <date> · [r] retry` (or `FEATURED WORK` + `GitHub stats offline · [r] retry` when no snapshot is present), with zero fabricated numbers.
- **Diagnostics (`diag`):** run `diag` inside `[5] Shell` to inspect `raw` vs `mirror` status, latency (`ms`), chosen source, and `updatedAt` (strictly without OS paths, hostnames, env vars, or personal data).

## Network & Privacy

- **Remote hosts contacted automatically:** only `raw.githubusercontent.com` and (on failure, timeout, or the `450ms` hedge) `cdn.jsdelivr.net`, via read-only `HTTPS GET` requests (`redirect: 'error'`, redirects blocked). Zero calls are made to `api.github.com` from the visitor CLI.
- **Visitor panel (`visitor@localhost`):** computed 100% locally from `process.platform`, `process.arch`, `process.version`, terminal `columns × rows`, and the selected app theme ID. It **never** reads `os.hostname()`, `os.userInfo()`, `os.homedir()`, or environment variables, and sends **nothing** over the network.
- **No analytics or auth tokens:** the CLI sends no telemetry, cookies, analytics, or GitHub API tokens. As with any HTTPS request, your IP address is visible to the responding server (`GitHub Raw` or `jsDelivr / Cloudflare`).
- **CDN freshness trade-off:** `cdn.jsdelivr.net` caches branch assets for up to ~12 hours; `raw.githubusercontent.com` is always tried first (and given a `1.5s` upgrade grace window even after a mirror reply) to avoid serving stale cached copies when `raw` is reachable.
- **Interactive browser links only on keypress:** external links (`github.com`, `linkedin.com`, `leetcode.com`, `dropthing.cv`, `drive.google.com`, `*.vercel.app`) are never fetched in the background and only open in your default browser when you explicitly press `g`, `l`, `c`, `m`, `Enter`, `o`, or `f`.

## Requirements

- **Node.js `>= 18.0.0`** (verified on Node 18, 20, 22, and 26).
- Interactive TTY terminal (Windows Terminal, PowerShell, bash, or zsh).

## Tools & Stack

### Runtime & Build Packages

| Tool | Version | Purpose |
|---|---|---|
| `ink` | `^5.2.1` | React terminal renderer powered by Yoga flexbox layout |
| `react` | `^18.3.1` | Component tree and state hooks (`useState`, `useEffect`) |
| `open` | `^10.1.0` | Cross-platform browser/URI launcher for links and repos |
| `typescript` | `^5.7.2` | Strict static type checking (`tsc --noEmit`) |
| `tsup` | `^8.4.0` | Zero-config esbuild bundler producing the `dist/cli.js` ESM binary |
| `@types/react` | `^18.3.12` | TypeScript definitions for React 18 |
| `@types/node` | `^22.0.0` | TypeScript definitions for Node.js runtime APIs |

### Built-In Platform Capabilities Used

- **GitHub Actions (`actions/checkout@v4`, `actions/setup-node@v4`)**: Scheduled `github-stats.json` snapshot sync (`stats` orphan branch).
- **Node.js `fetch` + `AbortController`** (Node `>=18`): Non-blocking GitHub telemetry and `portfolio.json` sync with bounded byte reading (`64 KB`).
- **ANSI Escape Sequences**: Alternate screen buffer (`\x1b[?1049h` / `\x1b[?1049l`), alternate scroll guard (`\x1b[?1007s\x1b[?1007l`), and cursor visibility (`\x1b[?25l` / `\x1b[?25h`) with `finally` and signal cleanup (`SIGINT`, `SIGTERM`, `exit`, `uncaughtException`, `unhandledRejection`). SGR mouse reporting (`\x1b[?1000h\x1b[?1006h` / `\x1b[?1000l\x1b[?1006l`) is enabled only while `[5] Shell` is active, enabling mouse-wheel scroll with the `▲ N lines above` indicator. Pass `--no-mouse` to disable if your terminal forwards wheel events as literal characters.

## Local Development

```bash
npm install
npm run typecheck
npm run build
npm start
```

Test the linked binary locally:

```bash
npm link
akshit
```

Verify package contents before publishing:

```bash
npm pack --dry-run
```

## Publishing Checklist

1. Enable 2FA on the npm account with publish access to `@zen-folio`.
2. Verify `npm run fetch:snapshot`, `npm run typecheck`, `npm run build`, `npm run verify:release`, and `npm pack --dry-run` (tarball should contain only `LICENSE`, `README.md`, `dist/cli.js`, and `package.json`; `prepublishOnly` runs those steps in order automatically).
3. Log in and publish publicly:

```bash
npm login
npm publish --access public
```

4. Test `npx @zen-folio/akshit` from a fresh directory.

## Credits

- Default Cyber-Zen color inspiration: [Catppuccin Mocha](https://catppuccin.com/) palette.

## License

MIT — see [LICENSE](LICENSE).
