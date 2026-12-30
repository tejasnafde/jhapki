import { describe, expect, it } from 'vitest';
import {
  COIL_MAX, COIL_STEP, HEADROOM, KEYS, adShown, clock, coilAt, coilMinutes, coilPart, crossfade, duration, fadeSeconds, gainOf, isWorn, left, limit, limiterCurve,
  names, nightLevel, nightPoints, readMix, reviewDue, shortNames, speedAt, valueAt, COIL, COIL_POINTS, type Key,
} from './logic';

describe('words', () => {
  it('joins the names like a sentence', () => {
    expect(names(['fan'])).toBe('Ceiling fan');
    expect(names(['rain', 'fan', 'train'])).toBe('Rain on tin, ceiling fan and night train');
    expect(shortNames(['rain', 'crickets'])).toBe('Rain and crickets');
  });
  it('writes times', () => {
    expect([left(3700), left(61), left(60), left(59.2), left(-1)]).toEqual(['1 hr 1 min', '2 min', '1 min', '60 sec', '0 sec']);
    expect([duration(45), duration(60), duration(75), duration(120)]).toEqual(['45 min', '1 hour', '1 hr 15 min', '2 hours']);
    expect([clock(new Date(2026, 0, 1, 0, 5)), clock(new Date(2026, 0, 1, 12, 30)), clock(new Date(2026, 0, 1, 23, 9))]).toEqual(['12:05 am', '12:30 pm', '11:09 pm']);
  });
});

describe('the limiter', () => {
  it('leaves quiet sound alone and never clips three sounds at full volume', () => {
    expect(limit(0.5)).toBe(0.5);
    expect(limit(gainOf(1) * 3)).toBeLessThan(1);
    expect(gainOf(1) * 3).toBeLessThan(HEADROOM);
    const c = limiterCurve(1001);
    expect(c[500]).toBeCloseTo(0);
    for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThanOrEqual(c[i - 1]!);
    expect(Math.max(...c)).toBeLessThanOrEqual(1);
  });
});

describe('the night', () => {
  it('is full until the fade, then slopes to silence', () => {
    expect(nightLevel(301, 300)).toBe(1);
    expect(nightLevel(150, 300)).toBeGreaterThan(0.2);
    expect(nightLevel(0, 300)).toBe(0);
    expect(fadeSeconds(20, 300)).toBe(300);
  });
  it('gives the audio thread points that end silent and on time', () => {
    for (const [l, f] of [[2700, 300], [200, 300], [300, 300], [1, 60]] as const) {
      const pts = nightPoints(l, f, 1000);
      expect(pts.at(-1)![0]).toBeCloseTo(1000 + l);
      expect(pts.at(-1)![1]).toBe(0);
      for (let i = 1; i < pts.length; i++) {
        expect(pts[i]![0]).toBeGreaterThanOrEqual(pts[i - 1]![0]);
        expect(pts[i]![1]).toBeLessThanOrEqual(pts[i - 1]![1]);
      }
    }
    // Half way through the fade the line is where the picture says it is.
    expect(valueAt(nightPoints(2700, 300, 0), 2550)).toBeCloseTo(nightLevel(150, 300), 2);
  });
  it('crosses two recordings at the same loudness', () => {
    const a = crossfade('in', 1, 0, 2), b = crossfade('out', 1, 0, 2);
    a.forEach((p, i) => expect(p[1] ** 2 + b[i]![1] ** 2).toBeCloseTo(1, 5));
    expect(b.at(-1)![1]).toBe(0);
  });
  it('knows a volume at any moment', () => {
    expect(valueAt([[0, 0], [2, 1]], 1)).toBe(0.5);
    expect(valueAt([[0, 0], [2, 1]], 9)).toBe(1);
    expect(valueAt([], 1)).toBe(0);
  });
});

describe('the coil', () => {
  it('turns minutes into a length and back', () => {
    for (let m = COIL_STEP; m <= COIL_MAX; m += COIL_STEP) expect(coilMinutes(coilPart(m))).toBe(m);
  });
  it('finds the minutes under a finger, and does not jump to the next turn while dragging', () => {
    const at = (m: number) => COIL[Math.round(coilPart(m) * COIL_POINTS)]!;
    expect(coilAt(...at(90), null)).toBe(90);
    expect(Math.abs(coilAt(at(120)[0], at(120)[1], 30) - 30)).toBeLessThanOrEqual(25);
  });
  it('reads the regulator', () => {
    expect([-170, -120, -60, 0, 60, 120, 170].map(speedAt)).toEqual([1, 1, 2, 3, 4, 5, 5]);
  });
});

describe('when things may appear', () => {
  const ad = { view: 'home', hasTimer: false, noAds: false, ready: true, background: false };
  it('shows the banner only on the house, without a timer, in front, and unpaid', () => {
    expect(adShown(ad)).toBe(true);
    for (const p of [{ view: 'play' }, { hasTimer: true }, { noAds: true }, { ready: false }, { background: true }]) expect(adShown({ ...ad, ...p })).toBe(false);
  });
  it('asks for a rating once, by day, after three finished nights', () => {
    const now = new Date(2026, 0, 2, 9), due = { nights: 3, asked: false, endedAt: now.getTime() - 9 * 3600_000, playing: false, now };
    expect(reviewDue(due)).toBe(true);
    for (const p of [{ nights: 2 }, { asked: true }, { playing: true }, { endedAt: null }, { endedAt: now.getTime() - 60_000 }, { now: new Date(2026, 0, 2, 22) }]) expect(reviewDue({ ...due, ...p })).toBe(false);
  });
  it('knows headphones from a speaker', () => {
    expect(['Wired Headset', 'Bluetooth A2DP', 'Headphones', 'BluetoothA2DPOutput'].every(isWorn)).toBe(true);
    expect(['Speaker', 'Built-in Speaker', 'HDMI'].some(isWorn)).toBe(false);
  });
});

describe('saved mixes', () => {
  const takes = Object.fromEntries(KEYS.map((k) => [k, 2])) as Record<Key, number>;
  it('repairs what it can and drops the rest', () => {
    expect(readMix({ name: ' Hostel ', on: ['fan', 'fan', 'bell', 'rain'], vol: { fan: 9 }, take: { rain: 7 }, speed: 4 }, takes)).toEqual({ name: 'Hostel', on: ['fan', 'rain'], vol: { fan: 1, rain: 0.7 }, take: { fan: 0, rain: 0 }, speed: 4 });
    for (const bad of [null, 'x', {}, { on: ['bell'] }]) expect(readMix(bad, takes)).toBeNull();
    expect(readMix({ on: ['rain'] }, takes)!.name).toBe('Rain');
  });
});
