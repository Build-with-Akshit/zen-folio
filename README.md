# @zen-folio/akshit

Interactive terminal portfolio of Akshit. Run directly in your terminal with `npx`:

```bash
npx @zen-folio/akshit
```

## CLI Options

- `--cyber-zen` — Default calm cyan/mint theme
- `--matrix` — Green terminal theme
- `--breach` — Crimson red-team theme
- `--no-boot` — Skip the startup sequence
- `-v, --version` — Print version
- `-h, --help` — Show CLI help

## Local Development

```bash
npm install
npm run typecheck
npm run build
npm start
```

To test the global command locally before publishing:

```bash
npm link
akshit
```

## Tools & Stack

| Tool | Purpose |
|---|---|
| `ink` (`^5.2.1`) | React renderer for terminal user interfaces built on Yoga flexbox layout |
| `react` (`^18.3.1`) | Component model and state management driving the TUI views |
| `open` (`^10.1.0`) | Cross-platform browser launcher for project links and social profiles |
| `typescript` (`^5.7.2`) | Static type checking across UI components, themes, and data schemas |
| `tsup` (`^8.4.0`) | Zero-config bundler compiling TSX into a standalone ESM Node CLI binary |
| `@types/react` (`^18.3.12`) | TypeScript definitions for React 18 |
| `@types/node` (`^22.0.0`) | TypeScript definitions for Node.js runtime APIs |

## Credits

- Default Cyber-Zen color inspiration: [Catppuccin Mocha](https://catppuccin.com/) palette.
