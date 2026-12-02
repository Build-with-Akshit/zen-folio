import React from 'react';
import { render, type Instance } from 'ink';
import { App } from './App.js';
import {
  createMouseStdinController,
  type MouseStdinController,
} from './mouseInput.js';
import type { CliOptions } from './types.js';

declare const __CLI_VERSION__: string | undefined;

const VERSION = typeof __CLI_VERSION__ !== 'undefined' ? __CLI_VERSION__ : '1.0.0';

const ENTER_ALT_SCREEN = '\x1b[?1049h';
const EXIT_ALT_SCREEN = '\x1b[?1049l';
const SAVE_AND_DISABLE_ALT_SCROLL = '\x1b[?1007s\x1b[?1007l';
const RESTORE_ALT_SCROLL = '\x1b[?1007h\x1b[?1007r';
const HIDE_CURSOR = '\x1b[?25l';
const SHOW_CURSOR = '\x1b[?25h';
const CLEAR_HOME = '\x1b[2J\x1b[H';
const SYNC_BEGIN = '\x1b[?2026h';
const SYNC_END = '\x1b[?2026l';

/**
 * Wrap Ink multi-line / erase frames in DEC Mode 2026 synchronized output so
 * ConPTY / Windows Terminal swaps full frames atomically without erase flicker.
 */
function createSyncStdout(target: NodeJS.WriteStream): NodeJS.WriteStream {
  return new Proxy(target, {
    get(obj, prop) {
      if (prop === 'write') {
        return (
          chunk: string | Uint8Array,
          encodingOrCb?: BufferEncoding | ((err?: Error | null) => void),
          cb?: (err?: Error | null) => void
        ) => {
          const isFrame =
            typeof chunk === 'string' &&
            (chunk.includes('\n') || chunk.includes('\x1b[2K'));
          const payload = isFrame ? `${SYNC_BEGIN}${chunk}${SYNC_END}` : chunk;
          if (typeof encodingOrCb === 'function') {
            return obj.write(payload, encodingOrCb);
          }
          return encodingOrCb !== undefined
            ? obj.write(payload, encodingOrCb, cb)
            : obj.write(payload);
        };
      }
      const value = Reflect.get(obj, prop, obj);
      return typeof value === 'function' ? value.bind(obj) : value;
    },
  });
}

type ParseResult =
  | { action: 'run'; options: CliOptions }
  | { action: 'help' }
  | { action: 'version' }
  | { action: 'error'; message: string };

function parseArgs(argv: string[]): ParseResult {
  const options: CliOptions = {
    theme: 'cyber-zen',
    skipBoot: false,
    noAnim: false,
    noMouse: false,
    noGlow: false,
  };

  for (const arg of argv) {
    switch (arg) {
      case '--help':
      case '-h':
        return { action: 'help' };
      case '--version':
      case '-v':
        return { action: 'version' };
      case '--cyber-zen':
        options.theme = 'cyber-zen';
        break;
      case '--matrix':
        options.theme = 'matrix';
        break;
      case '--breach':
        options.theme = 'breach';
        break;
      case '--no-boot':
        options.skipBoot = true;
        break;
      case '--no-anim':
        options.noAnim = true;
        break;
      case '--no-mouse':
        options.noMouse = true;
        break;
      case '--no-glow':
        options.noGlow = true;
        break;
      default:
        return { action: 'error', message: `Unknown option: ${arg}` };
    }
  }

  return { action: 'run', options };
}

function printHelp(): void {
  process.stdout.write(
    [
      '@zen-folio/akshit - Interactive terminal portfolio of Akshit',
      '',
      'Usage: npx @zen-folio/akshit [options]',
      '',
      'Options:',
      '  --cyber-zen   Use Cyber-Zen theme (default)',
      '  --matrix      Use Matrix green theme',
      '  --breach      Use Breach red-team theme',
      '  --no-boot     Skip startup boot sequence',
      '  --no-anim     Disable Overview animations and live uptime ticker',
      '  --no-mouse    Disable mouse wheel reporting in Shell tab',
      '  --no-glow     Disable Home banner glow halo background',
      '  -v, --version Print package version',
      '  -h, --help    Show this help message',
      '',
    ].join('\n')
  );
}

let enteredAltScreen = false;
let terminalRestored = false;
let appInstance: Instance | undefined;
let mouseController: MouseStdinController | undefined;

function restoreTerminal(): void {
  if (!enteredAltScreen || terminalRestored) return;
  terminalRestored = true;

  mouseController?.dispose();

  if (process.stdin.isTTY && process.stdin.isRaw) {
    try {
      process.stdin.setRawMode(false);
    } catch {
      // Stdin may already be closed during process teardown.
    }
  }

  process.stdout.write(SYNC_END + RESTORE_ALT_SCROLL + SHOW_CURSOR + EXIT_ALT_SCREEN);
}

function handleExitSignal(): void {
  appInstance?.unmount();
  restoreTerminal();
  process.exit(0);
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));

  if (parsed.action === 'help') {
    printHelp();
    return;
  }

  if (parsed.action === 'version') {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  if (parsed.action === 'error') {
    process.stderr.write(`${parsed.message}\nRun with --help for available options.\n`);
    process.exitCode = 1;
    return;
  }

  if (!process.stdout.isTTY || !process.stdin.isTTY) {
    process.stdout.write(
      [
        '@zen-folio/akshit requires an interactive terminal (TTY).',
        'Run this command directly in Windows Terminal, PowerShell, bash, or zsh.',
        '',
      ].join('\n')
    );
    return;
  }

  process.on('SIGINT', handleExitSignal);
  process.on('SIGTERM', handleExitSignal);
  process.on('exit', restoreTerminal);

  process.on('uncaughtException', (err) => {
    appInstance?.unmount();
    restoreTerminal();
    console.error(err);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    appInstance?.unmount();
    restoreTerminal();
    console.error(reason);
    process.exit(1);
  });

  enteredAltScreen = true;
  process.stdout.write(
    ENTER_ALT_SCREEN + SAVE_AND_DISABLE_ALT_SCROLL + HIDE_CURSOR + CLEAR_HOME
  );

  mouseController = createMouseStdinController(
    process.stdin,
    process.stdout,
    !parsed.options.noMouse
  );

  const syncStdout = createSyncStdout(process.stdout);

  try {
    appInstance = render(
      <App
        initialTheme={parsed.options.theme}
        skipBoot={parsed.options.skipBoot}
        noAnim={parsed.options.noAnim}
        noMouse={parsed.options.noMouse}
        noGlow={parsed.options.noGlow}
        mouseController={mouseController}
      />,
      { exitOnCtrlC: true, stdin: mouseController.stdin, stdout: syncStdout }
    );
    await appInstance.waitUntilExit();
  } finally {
    restoreTerminal();
  }

  // Ensure idle HTTP keep-alive sockets do not delay returning the user's shell prompt.
  process.exit(0);
}

void main();
