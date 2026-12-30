// How the fan, the cooler and the regulator turn. Worklets without imports, so they can be tested on their own.

export const TAU = Math.PI * 2;
export const THIRD = TAU / 3;
/** The angle of the sharp still picture: the fan always stops exactly there. */
export const REST = THIRD / 48;

export interface Motor {
  /** Angle and speed, in radians and radians a second. */
  a: number;
  w: number;
  /** The angle it is coasting to; null while it runs or stands. */
  stop: number | null;
}

/** One step of the fan's motor. `aim` is the speed it should have; 0 lets it run down and settle on the still picture. */
export function motor(m: Motor, aim: number, dt: number): Motor {
  'worklet';
  let { a, w, stop } = m;
  if (aim > 0) {
    stop = null;
    w += (aim - w) * (1 - Math.exp(-dt / 0.9));
  } else if (w > 0) {
    if (w > 1.3) {
      w *= Math.exp(-dt / 1.7);
    } else {
      if (stop === null) stop = Math.ceil((a - REST + 0.35) / THIRD) * THIRD + REST;
      w = Math.min(w, (stop - a) * 1.15);
      if (stop - a < 0.0015) return { a: stop, w: 0, stop: null };
    }
  }
  return { a: a + w * dt, w, stop };
}

/** How much of the sharp still picture to show over the turning ones: 1 at rest, 0 while it turns. */
export function restShare(m: Motor): number {
  'worklet';
  if (m.w === 0) return 1;
  if (m.stop === null) return 0;
  return Math.max(0, 1 - Math.abs(m.stop - m.a) / 0.05);
}

/** Radians a second for the five stops of the regulator. */
export const FAN_SPEEDS = [1.9, 3, 4.4, 6, 7.8] as const;
