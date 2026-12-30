// The rules of the app without a phone: the engine is replaced by a list of what it was told to do.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Handlers } from './engine';

const fake = vi.hoisted(() => {
  // The app gets a number from require() of a picture or a recording. Node would try to run the file.
  const { extensions } = process.getBuiltinModule('node:module').createRequire(import.meta.url);
  for (const type of ['.mp3', '.jpg']) extensions[type] = (m) => { m.exports = 1; };
  return { store: new Map<string, unknown>(), handlers: null as unknown, left: null as number | null, ask: 0 };
});
vi.mock('./engine', () => ({
  setHandlers: (h: unknown) => { fake.handlers = h; },
  start: vi.fn(), change: vi.fn(), volume: vi.fn(), stop: vi.fn(), pause: vi.fn(), finish: vi.fn(), setFade: vi.fn(), setAlongside: vi.fn(), stayQuiet: vi.fn(), showNowPlaying: vi.fn(async () => {}),
  play: vi.fn(async () => true), setTimer: vi.fn((t: { total: number } | null) => { fake.left = t ? t.total : null; }), timeLeft: () => fake.left,
}));
vi.mock('./storage', () => ({ getJSON: (_k: string, d: unknown) => d, setJSON: (k: string, v: unknown) => { fake.store.set(k, v); } }));
vi.mock('./telemetry', () => ({ recordError: vi.fn() }));
vi.mock('./review', () => ({ askForReview: vi.fn(async () => { fake.ask++; }) }));

const engine = await import('./engine');
const p = await import('./player');
const s = () => p.usePlayer.getState();
const phone = () => fake.handlers as Handlers;
const clean = p.usePlayer.getState();

beforeEach(() => {
  vi.clearAllMocks();
  fake.left = null;
  p.usePlayer.setState(clean, true);
});

describe('the house', () => {
  it('lights a sound, takes three at most, and puts them out', () => {
    p.toggle('fan');
    expect(s()).toMatchObject({ on: ['fan'], playing: true, settings: { firstRun: false } });
    p.toggle('rain');
    p.toggle('train');
    p.toggle('crickets');
    expect(s().on).toEqual(['fan', 'rain', 'train']);
    expect(s().toast!.text).toMatch(/^Three at a time/);
    p.show(2);
    p.toggle('fan');
    expect(s()).toMatchObject({ on: ['rain', 'train'], cur: 1 });
    p.toggle('rain');
    p.go('play');
    p.toggle('train');
    expect(s()).toMatchObject({ on: [], playing: false, view: 'home', cur: 0 });
  });
  it('goes back one step at a time', () => {
    p.toggle('fan');
    p.go('play');
    p.openSheet('timer');
    expect([p.back(), s().sheet, s().view]).toEqual([true, null, 'play']);
    expect([p.back(), s().view]).toEqual([true, 'home']);
    expect(p.back()).toBe(false);
  });
});

describe('the end of the night', () => {
  it('turns everything off behind the black screen, and a touch leads to the house', () => {
    p.toggle('rain');
    p.go('play');
    p.lightCoil(45);
    expect(engine.setTimer).toHaveBeenCalledWith({ total: 2700, fade: 300 });
    phone().onNightOver();
    expect(s()).toMatchObject({ on: [], playing: false, timer: null, asleep: true, view: 'play', settings: { nights: 1 } });
    expect(s().settings.endedAt).not.toBeNull();
    p.wake();
    expect(s()).toMatchObject({ view: 'home', asleep: false });
  });
});

describe('calls and headphones', () => {
  it('comes back slowly after a call', () => {
    p.toggle('rain');
    phone().onHeld('other');
    expect(s()).toMatchObject({ playing: false, hold: 'other' });
    phone().onFree();
    expect(engine.play).toHaveBeenLastCalledWith(5);
    expect(s()).toMatchObject({ playing: true, hold: null });
  });
  it('stays quiet when the user does not want that, or when headphones came out', () => {
    p.toggle('rain');
    p.saveSettings({ afterCall: false });
    phone().onHeld('other');
    phone().onFree();
    expect(s().playing).toBe(false);
    p.saveSettings({ afterCall: true });
    phone().onHeld('plug');
    phone().onFree();
    expect(s().playing).toBe(false);
    expect(engine.stayQuiet).toHaveBeenCalledTimes(2);
  });
});

describe('mixes', () => {
  it('saves a mix and plays it again the same way', () => {
    p.toggle('fan');
    p.toggle('rain');
    p.setVolume('rain', 0.3, true);
    p.setSpeed(5);
    p.saveMix('  Hostel ');
    expect(fake.store.get('saved')).toEqual([{ name: 'Hostel', on: ['fan', 'rain'], vol: { fan: 0.7, rain: 0.3 }, take: { fan: 0, rain: 0 }, speed: 5 }]);
    p.setSpeed(1);
    p.setVolume('rain', 1, true);
    p.toggle('fan');
    p.loadMix('own', 0);
    expect(s()).toMatchObject({ on: ['fan', 'rain'], speed: 5, view: 'play' });
    expect(s().vol.rain).toBe(0.3);
  });
});
