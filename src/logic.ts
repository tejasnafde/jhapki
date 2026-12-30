// The parts with rules in them, kept free of React Native so they can be tested on their own.

export const KEYS = ['fan', 'rain', 'train', 'cooler', 'crickets'] as const;
export type Key = (typeof KEYS)[number];
export const MAX_SOUNDS = 3;

/* ---------- words ---------- */

export const NAMES: Record<Key, { name: string; short: string }> = {
  fan: { name: 'Ceiling fan', short: 'Fan' },
  rain: { name: 'Rain on tin', short: 'Rain' },
  train: { name: 'Night train', short: 'Train' },
  cooler: { name: 'Desert cooler', short: 'Cooler' },
  crickets: { name: 'Crickets', short: 'Crickets' },
};

const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const names = (ks: readonly Key[]) => list(ks.map((k, i) => (i ? lowerFirst(NAMES[k].name) : NAMES[k].name)));
export const shortNames = (ks: readonly Key[]) => list(ks.map((k, i) => (i ? NAMES[k].short.toLowerCase() : NAMES[k].short)));

/** Time left, for a running timer. */
export function left(s: number): string {
  if (s >= 3600) return `${Math.floor(s / 3600)} hr ${Math.floor((s % 3600) / 60)} min`;
  return s >= 60 ? `${Math.ceil(s / 60)} min` : `${Math.max(0, Math.ceil(s))} sec`;
}
/** A length the user picks. */
export function duration(m: number): string {
  if (m < 60) return `${m} min`;
  if (m % 60) return `${Math.floor(m / 60)} hr ${m % 60} min`;
  return m === 60 ? '1 hour' : `${m / 60} hours`;
}
export function clock(d: Date): string {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/* ---------- loudness ---------- */

/** Slider position (0 to 1) to gain. Loudness is heard on a curve, so the slider is not linear. */
export const gainOf = (v: number) => 2.2 * Math.pow(v, 1.8);
export const clampVol = (v: number) => (Number.isFinite(v) ? Math.max(0.03, Math.min(1, v)) : 0.7);
/** Light follows volume: a quiet sound is a dim lamp. */
export const lamp = (v: number) => 0.38 + 0.62 * v;

/** The mix is divided by this before the limiter, whose curve only covers -1 to 1. */
export const HEADROOM = 8;
const KNEE = 0.6;
/** Leaves everything under the knee alone and bends louder peaks so that three sounds at full volume never clip. */
export const limit = (x: number) => {
  const a = Math.abs(x);
  return a <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)));
};
export function limiterCurve(size = 16385): Float32Array<ArrayBuffer> {
  const c = new Float32Array(size);
  for (let i = 0; i < size; i++) c[i] = limit(((i / (size - 1)) * 2 - 1) * HEADROOM);
  return c;
}

/* ---------- volume lines: what a gain is told to do, so its value at any moment is known without asking ---------- */

export type Point = readonly [time: number, value: number];

export function valueAt(line: readonly Point[], t: number): number {
  const first = line[0], last = line[line.length - 1];
  if (!first || !last) return 0;
  if (t <= first[0]) return first[1];
  if (t >= last[0]) return last[1];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!;
    if (t <= b[0]) return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
  }
  return last[1];
}

/** How loud the night is, with `leftSec` to go and a fade of `fadeSec`: 1 until the fade, then a gentle slope to 0. */
export const nightLevel = (leftSec: number, fadeSec: number) => (leftSec >= fadeSec ? 1 : Math.pow(Math.max(0, leftSec / fadeSec), 1.7));
/** The fade never takes longer than the timer itself. */
export const fadeSeconds = (fadeMin: number, totalSec: number) => Math.min(fadeMin * 60, totalSec);

const STEPS = 24;
/**
 * The whole rest of the night as points for the audio clock. The audio thread then does the fade alone, so it
 * finishes on time with the phone locked and the app's own code asleep.
 */
export function nightPoints(leftSec: number, fadeSec: number, now: number): Point[] {
  const end = now + leftSec, settle = Math.min(0.8, leftSec / 2);
  const pts: Point[] = [[now + settle, nightLevel(leftSec - settle, fadeSec)]];
  const from = Math.min(fadeSec, leftSec - settle);
  if (leftSec - settle > fadeSec) pts.push([end - fadeSec, 1]);
  for (let i = 1; i <= STEPS; i++) {
    const l = from * (1 - i / STEPS);
    pts.push([end - l, nightLevel(l, fadeSec)]);
  }
  return pts;
}

/** Equal-power crossfade: the two recordings together stay as loud as one. */
export function crossfade(dir: 'in' | 'out', level: number, now: number, secs: number): Point[] {
  return Array.from({ length: 12 }, (_, i) => {
    const q = ((i + 1) / 12) * (Math.PI / 2);
    return [now + (secs * (i + 1)) / 12, level * (dir === 'in' ? Math.sin(q) : i === 11 ? 0 : Math.cos(q))] as const;
  });
}

/* ---------- headphones ---------- */

/** True for an output someone wears. Names differ: the first group is Android's, the second iPhone's. */
export const isWorn = (category: string) =>
  /^(Wired Headset|Wired Headphones|Bluetooth A2DP|Bluetooth LE Headset|USB Headset|USB Device)$/.test(category) ||
  /^(Headphones|BluetoothA2DPOutput|BluetoothLE|USBAudio)$/.test(category);

/* ---------- when the banner and the rating card may appear ---------- */

export interface AdState { view: string; hasTimer: boolean; noAds: boolean; ready: boolean; background: boolean }
/** Only on the house screen, never with a timer running, never in the background, never after paying. */
export const adShown = (s: AdState) => s.view === 'home' && !s.hasTimer && !s.noAds && s.ready && !s.background;

export interface ReviewState { nights: number; asked: boolean; endedAt: number | null; playing: boolean; now: Date }
/** The daytime after a third finished night. Never at bedtime, never while something plays, and once only. */
export function reviewDue(r: ReviewState): boolean {
  if (r.asked || r.playing || r.nights < 3 || r.endedAt == null) return false;
  const h = r.now.getHours();
  return h >= 6 && h < 20 && r.now.getTime() - r.endedAt >= 4 * 3600_000;
}

/* ---------- saved mixes ---------- */

export interface Mix {
  name: string;
  on: Key[];
  vol: Partial<Record<Key, number>>;
  take: Partial<Record<Key, number>>;
  speed?: number;
}
export const NAME_MAX = 28;

const isKey = (k: unknown): k is Key => (KEYS as readonly unknown[]).includes(k);
/** Reads a mix from storage. Null when it holds nothing this version can play. */
export function readMix(raw: unknown, takes: Record<Key, number>): Mix | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<Mix>;
  const on = Array.isArray(m.on) ? [...new Set(m.on.filter(isKey))].slice(0, MAX_SOUNDS) : [];
  if (!on.length) return null;
  const vol: Mix['vol'] = {}, take: Mix['take'] = {};
  for (const k of on) {
    vol[k] = clampVol(Number(m.vol?.[k] ?? 0.7));
    const t = m.take?.[k];
    take[k] = typeof t === 'number' && Number.isInteger(t) && t >= 0 && t < takes[k] ? t : 0;
  }
  const speed = typeof m.speed === 'number' && m.speed >= 1 && m.speed <= 5 ? Math.round(m.speed) : undefined;
  const name = typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, NAME_MAX) : shortNames(on);
  return { name, on, vol, take, ...(speed ? { speed } : {}) };
}

/* ---------- the timer is a mosquito coil: it burns from the outer end to the middle ---------- */

export const COIL_MAX = 180;
export const COIL_STEP = 5;
export const COIL_POINTS = 360;
/** 361 points along the coil, the same distance apart, from the middle outwards. */
export const COIL: readonly (readonly [number, number])[] = (() => {
  const turns = 3.3 * Math.PI * 2, raw: [number, number, number][] = [];
  let l = 0;
  for (let i = 0; i <= 3000; i++) {
    const a = (i / 3000) * turns - 0.9, r = 20 + (88 * i) / 3000, x = Math.cos(a) * r, y = Math.sin(a) * r;
    const p = raw[i - 1];
    if (p) l += Math.hypot(x - p[0], y - p[1]);
    raw.push([x, y, l]);
  }
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i <= COIL_POINTS; i++) {
    while (raw[j]![2] < (l * i) / COIL_POINTS && j < 3000) j++;
    out.push([raw[j]![0], raw[j]![1]]);
  }
  return out;
})();
export const coilPath = (f: number) => `M${COIL.slice(0, Math.max(2, Math.round(f * COIL_POINTS) + 1)).map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`;
/** Minutes to how much of the coil is left, and back. A little always stays, so there is something to hold. */
export const coilPart = (min: number) => 0.06 + (0.94 * Math.min(COIL_MAX, min)) / COIL_MAX;
export const coilMinutes = (f: number) => Math.max(COIL_STEP, Math.min(COIL_MAX, Math.round((((f - 0.06) / 0.94) * COIL_MAX) / COIL_STEP) * COIL_STEP));
/** The minutes under a finger at x, y. While it drags, only the nearby part of the coil counts, so it cannot jump between turns. */
export function coilAt(x: number, y: number, from: number | null): number {
  const here = from == null ? 0 : coilPart(from) * COIL_POINTS;
  let best = Infinity, at = here;
  COIL.forEach((p, i) => {
    if (from != null && Math.abs(i - here) > 46) return;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best) { best = d; at = i; }
  });
  return coilMinutes(at / COIL_POINTS);
}

/** The regulator: five stops, 60 degrees apart, from an angle measured clockwise from the top. */
export const speedAt = (deg: number) => Math.max(1, Math.min(5, Math.round((deg + 120) / 60) + 1));
