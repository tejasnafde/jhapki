// The rule that keeps silent files out of a release.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { standins } = require('../scripts/standins.js') as { standins: (dir: string) => string[] };
const real = join(import.meta.dirname, '../assets/sounds');
let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'sounds-')); });
afterEach(() => { rmSync(dir, { recursive: true }); });

it('tells silence from sound', () => {
  writeFileSync(join(dir, 'rain.mp3'), randomBytes(50_000));
  writeFileSync(join(dir, 'quiet.mp3'), Buffer.alloc(50_000, 'frame'));
  writeFileSync(join(dir, 'empty.mp3'), '');
  expect(standins(dir)).toEqual(['empty', 'quiet']);
  expect(standins(real)).not.toContain('fan-wind');
});

it('lets a release build start only when every recording is real', () => {
  const load = (flag: string) => spawnSync(process.execPath, ['-e', "require('./app.config.js')"], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, APP_TEST_TOOLS: flag }, encoding: 'utf8' });
  expect(load('1').status).toBe(0);
  const release = load(''), silent = standins(real);
  expect(release.status === 0).toBe(silent.length === 0);
  for (const name of silent) expect(release.stderr).toContain(name);
});
