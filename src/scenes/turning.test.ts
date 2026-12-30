import { describe, expect, it } from 'vitest';
import { FAN_SPEEDS, REST, THIRD, motor, restShare, type Motor } from './turning';

const run = (m: Motor, aim: number, secs: number) => {
  for (let i = 0; i < secs * 60; i++) m = motor(m, aim, 1 / 60);
  return m;
};

describe('the ceiling fan', () => {
  it('runs up to each speed', () => {
    for (const s of FAN_SPEEDS) expect(run({ a: REST, w: 0, stop: null }, s, 10).w).toBeCloseTo(s, 2);
  });
  it('always comes to rest exactly on the still picture, and never turns back', () => {
    for (const s of FAN_SPEEDS) {
      let m = run({ a: REST, w: 0, stop: null }, s, 5 + s / 7);
      for (let i = 0; i < 60 * 40 && m.w > 0; i++) {
        const next = motor(m, 0, 1 / 60);
        expect(next.a).toBeGreaterThanOrEqual(m.a);
        m = next;
      }
      expect(m.w).toBe(0);
      const turns = (m.a - REST) / THIRD;
      expect(turns).toBeCloseTo(Math.round(turns), 6);
      expect(restShare(m)).toBe(1);
    }
  });
  it('hides the still picture while it turns', () => {
    expect(restShare(run({ a: REST, w: 0, stop: null }, 4.4, 3))).toBe(0);
  });
});
