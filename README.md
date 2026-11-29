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
| `-v, --version` | Print package version |
| `-h, --help` | Show CLI usage |

## Controls

| Key | Action |
|---|---|
| `↑`/`↓`, `j`/`k`, `1`–`6`, `Tab` | Switch tabs in `NAVIGATION` |
| `Enter`, `→` | Focus active pane (`Projects`, scrollable lists, or `Shell`) |
| `Esc`, `←` | Return focus from active pane to `NAVIGATION` |
| `↑`/`↓`, `j`/`k` (in `Projects`) | Browse projects (`DropThing`, `GitHub Profile APIs`, `IP Map Counter`) |
| `Enter` / `o` (in `Projects`) | Open selected project GitHub repository |
| `Ctrl+Enter` / `l` (in `Projects`) | Open selected project deployed live link |
| `r` | Refresh live GitHub stats (tab 5) |
| `t` | Cycle active theme live |
| `/` | Jump directly into Mini-Shell input mode |
| `q`, `Ctrl+C` | Exit and restore original terminal screen and cursor |

### Mini-Shell Commands

- `help`, `whoami`, `links`, `skills`, `projects`, `achievements`, `neofetch`
- `open <github|linkedin|leetcode|email|dropthing|ip-map|profile-apis>`
- `theme [cyber-zen|matrix|breach]`
- `sudo hire akshit`
- `clear`, `exit` (`Tab` completes commands, `↑`/`↓` recalls history, `Ctrl+L` clears screen)

## Live Data Updates (`portfolio.json`)

On launch, the CLI fetches [`portfolio.json`](https://raw.githubusercontent.com/Build-with-Akshit/zen-folio/master/portfolio.json) from the `master` branch of `Build-with-Akshit/zen-folio` in the background during boot (`2s` timeout).

- Editing `portfolio.json` on GitHub updates every future `npx` run without republishing to npm.
- Bundled fallback data in `src/data/profile.ts` is used automatically when offline, timed out, or on schema mismatch.
- Guards applied to remote JSON: `schemaVersion === 1` validation, `64 KB` response byte limit, ANSI escape and control-character stripping, `https://` URL enforcement (`mailto:` restricted to email), and `[SHIPPED]` skill tag validation.
- `package.json` uses `"files": ["dist"]`, so `portfolio.json` and `src/` stay out of the published npm package.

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

- **Node.js `fetch` + `AbortController`** (Node `>=18`): Non-blocking GitHub REST API telemetry and `portfolio.json` sync with bounded byte reading (`64 KB`).
- **ANSI Escape Sequences**: Alternate screen buffer (`\x1b[?1049h` / `\x1b[?1049l`) and cursor visibility (`\x1b[?25l` / `\x1b[?25h`) with `finally` and signal cleanup (`SIGINT`, `SIGTERM`, `exit`, `uncaughtException`, `unhandledRejection`).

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
2. Verify `npm run typecheck`, `npm run build`, and `npm pack --dry-run` (tarball should contain only `dist/cli.js`, `README.md`, and `package.json`).
3. Log in and publish publicly:

```bash
npm login
npm publish --access public
```

4. Test `npx @zen-folio/akshit` from a fresh directory.

## Credits

- Default Cyber-Zen color inspiration: [Catppuccin Mocha](https://catppuccin.com/) palette.
