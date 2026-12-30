// The rule that keeps silent files out of every build.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
});

it('starts no build with a silent recording', () => {
  expect(standins(real)).toEqual([]);
  expect(readdirSync(real)).toHaveLength(10);
  const app = join(import.meta.dirname, '..');
  for (const f of ['app.config.js', 'scripts/standins.js']) { mkdirSync(join(dir, f, '..'), { recursive: true }); copyFileSync(join(app, f), join(dir, f)); }
  mkdirSync(join(dir, 'assets/sounds'), { recursive: true });
  const load = () => spawnSync(process.execPath, ['-e', "require('./app.config.js')"], { cwd: dir, encoding: 'utf8' });
  copyFileSync(join(real, 'fan-wind.mp3'), join(dir, 'assets/sounds/fan-wind.mp3'));
  expect(load().status).toBe(0);
  writeFileSync(join(dir, 'assets/sounds/rain-kolkata.mp3'), Buffer.alloc(50_000));
  expect(load().status).not.toBe(0);
  expect(load().stderr).toContain('rain-kolkata');
});
