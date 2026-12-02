/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };

let bundledSnapshot: unknown = null;
if (existsSync('./.snapshot.json')) {
  bundledSnapshot = JSON.parse(readFileSync('./.snapshot.json', 'utf8')) as unknown;
}

export default defineConfig({
  entry: ['src/cli.tsx'],
  format: ['esm'],
  target: 'node18',
  platform: 'node',
  clean: true,
  minify: false,
  sourcemap: false,
  dts: false,
  define: {
    __CLI_VERSION__: JSON.stringify(pkg.version),
    __BUNDLED_GITHUB_SNAPSHOT__: JSON.stringify(bundledSnapshot),
  },
  banner: {
    js: '#!/usr/bin/env node',
  },
});
