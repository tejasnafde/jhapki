// The moving parts of each picture, drawn with Skia on the UI thread. Every function is a picture of one moment `t`,
// so nothing has to be remembered between frames. Positions are on the 390 x 844 room pictures and the 780 x 1040
// house picture; the renderer prints them (mark() in tools/model).
import { BlendMode, ClipOp, FilterMode, MipmapMode, PaintStyle, Skia, StrokeCap, TileMode, type SkCanvas, type SkImage, type SkPaint } from '@shopify/react-native-skia';
import { TAU, THIRD } from './turning';

/** A number from 0 to 1 that is always the same for the same seed. */
function chance(seed: number): number {
  'worklet';
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
const between = (seed: number, a: number, b: number) => a + chance(seed) * (b - a);
const many = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

function part(v: number): number {
  'worklet';
  return v - Math.floor(v);
}
function stroke(color: string, width: number): SkPaint {
  'worklet';
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setStyle(PaintStyle.Stroke);
  p.setStrokeWidth(width);
  p.setColor(Skia.Color(color));
  return p;
}
function fill(color: string): SkPaint {
  'worklet';
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
}
function image(c: SkCanvas, im: SkImage, sx: number, sw: number, x: number, y: number, w: number, h: number, paint: SkPaint): void {
  'worklet';
  c.drawImageRectOptions(im, Skia.XYWHRect(sx, 0, sw, im.height()), Skia.XYWHRect(x, y, w, h), FilterMode.Linear, MipmapMode.None, paint);
}

/* ---------- the big fan ---------- */

/** Between two pictures it fades from one to the next; at speed it averages the ones a frame passes over, like a camera. */
export function drawFan(c: SkCanvas, frames: SkImage[], a: number, w: number): void {
  'worklet';
  const q = (a / THIRD) * 24, i = Math.floor(q), n = Math.min(3, Math.max(1, Math.round(((w / 60) / THIRD) * 24)));
  const paint = Skia.Paint();
  for (let j = 0; j < n; j++) {
    const im = frames[(((i - j) % 24) + 24) % 24];
    paint.setAlphaf(1 / (j + 1));
    if (im) image(c, im, 0, im.width(), 0, 0, 390, 844, paint);
  }
  const next = frames[(((i + 1) % 24) + 24) % 24];
  if (n === 1 && next) {
    paint.setAlphaf(q - i);
    image(c, next, 0, next.width(), 0, 0, 390, 844, paint);
  }
}

/** The small fan in the house: only the strip of picture round its blades changes. */
export function drawWhirl(c: SkCanvas, strip: SkImage, a: number): void {
  'worklet';
  const w = strip.width() / 12, i = ((Math.floor((a / THIRD) * 12) % 12) + 12) % 12;
  image(c, strip, i * w, w, 170, 322, 260, 60, Skia.Paint());
}

/* ---------- rain ---------- */

const DROPS = many(170, (i) => ({ x: between(i, -10, 400), y: chance(i + 500), v: between(i + 900, 0.6, 1.4) }));
const EAVE = many(14, (i) => ({ x: 6.2 + 30 * i, p: chance(i + 40), v: between(i + 60, 0.8, 1.25), n: 3 + (i % 3), y: between(i + 80, 588, 612) }));
/** Washing, a pot and a post stand in front of the falling rain. */
const IN_FRONT = [[14, 214, 66, 94], [90, 212, 66, 114], [262, 176, 14, 54], [268, 342, 58, 90]] as const;

export function drawRain(c: SkCanvas, t: number): void {
  'worklet';
  c.save();
  c.clipRect(Skia.XYWHRect(0, 178, 390, 252), ClipOp.Intersect, true);
  for (const [x, y, w, h] of IN_FRONT) c.clipRect(Skia.XYWHRect(x, y, w, h), ClipOp.Difference, true);
  const far = stroke('#b9cad2', 0.7);
  far.setAlphaf(0.26);
  for (const d of DROPS) {
    const y = 170 + part(d.y + t * 1.5 * d.v) * 270;
    c.drawLine(d.x, y, d.x - 1.2, y + 15 * d.v, far);
  }
  c.restore();
  // Water runs off the edge of the tin and lands on the floor, brighter near the bulb.
  for (let k = 0; k < EAVE.length; k++) {
    const e = EAVE[k]!, near = Math.max(0, 1 - Math.abs(e.x - 268) / 330), fall = 0.95 * e.v;
    const line = stroke(`rgb(255,${Math.round(190 + 40 * (1 - near))},${Math.round(130 + 90 * (1 - near))})`, 1);
    line.setStrokeCap(StrokeCap.Round);
    for (let j = 0; j < e.n; j++) {
      const run = e.p + j / e.n + t * fall, q = part(run), y = 173 + q * q * (e.y - 173);
      line.setAlphaf(0.16 + 0.34 * near);
      line.setStrokeWidth(1.5 - q * 0.6);
      c.drawLine(e.x, y, e.x, Math.min(e.y, y + 7 + 34 * q), line);
      // The ring it leaves: this drop has just started again, so the last one landed q / fall seconds ago.
      const age = (q / fall) * 2.3;
      if (age >= 1) continue;
      const rx = 2 + 12 * age, ry = 0.7 + 3.4 * age, x = e.x + (chance(Math.floor(run) * 7 + k * 31 + j) - 0.5) * 6;
      line.setAlphaf((1 - age) * (0.14 + 0.3 * near));
      line.setStrokeWidth(0.8);
      c.drawOval(Skia.XYWHRect(x - rx, e.y - ry, rx * 2, ry * 2), line);
    }
  }
}

const ROOF = many(120, (i) => ({ x: chance(i + 1300), y: chance(i + 1500), v: between(i + 1700, 0.6, 1.4) }));
/** Rain on the roof of the house, on the 780 x 1040 picture. */
export function drawRoofRain(c: SkCanvas, t: number): void {
  'worklet';
  const p = stroke('#a9c6d8', 1.7);
  for (const d of ROOF) {
    const x = 40 + d.x * 600, end = 225 + d.x * 40 + 60 * d.v, y = part(d.y + t * 1.1 * d.v) * end;
    p.setAlphaf(0.12 + 0.2 * d.v);
    c.drawLine(x, y, x - 3, Math.min(end, y + 34 * d.v), p);
  }
}

/* ---------- train ---------- */

const FAR = many(9, (i) => ({ x: chance(i + 2100), y: chance(i + 2200), v: between(i + 2300, 0.5, 1.6) }));
const CYCLE = 8;
export function drawTrain(c: SkCanvas, sweep: SkImage, t: number): void {
  'worklet';
  const p = fill('#ffb765');
  for (const d of FAR) {
    p.setColor(Skia.Color(d.v > 1.2 ? '#ffe2b0' : '#ffb765'));
    p.setAlphaf(0.55);
    c.drawRect(Skia.XYWHRect(268 - part(d.x + t * 0.05 * d.v) * 145, 385 + Math.floor(d.y * 4) * 15.8, 1.6 * d.v, 1.5), p);
  }
  // Once in about eight seconds, never at the same moment, a trackside lamp goes past and its light crosses the bunks.
  const turn = Math.floor(t / CYCLE), at = (t - turn * CYCLE - chance(turn + 77) * (CYCLE - 1.6)) / 1.5;
  if (at <= 0 || at >= 1) return;
  const q = at * 7, i = Math.floor(q), f = q - i, light = Math.pow(Math.sin(at * Math.PI), 0.6) * 0.8, w = sweep.width() / 8;
  const add = Skia.Paint();
  add.setBlendMode(BlendMode.Screen);
  add.setAlphaf(light * (1 - f));
  image(c, sweep, i * w, w, 0, 0, 390, 844, add);
  if (i < 7) {
    add.setAlphaf(light * f);
    image(c, sweep, (i + 1) * w, w, 0, 0, 390, 844, add);
  }
}
/** The coach sways a little. */
export function sway(t: number): { x: number; y: number } {
  'worklet';
  return { x: Math.sin(t * 5.1) * 0.5 + Math.sin(t * 1.7) * 0.9, y: Math.sin(t * 7.3) * 0.45 };
}

/* ---------- cooler ---------- */

const DRIPS = many(5, (i) => ({ x: 98 + i * 58 + between(i + 3100, -14, 14), p: chance(i + 3200), v: between(i + 3300, 0.5, 0.8) }));
export function drawCooler(c: SkCanvas, blades: SkImage, a: number, t: number): void {
  'worklet';
  // The blades sit behind the grille: 8 pictures of a fifth of a turn, in a round opening.
  const w = blades.width() / 8, i = ((Math.floor((a / (TAU / 5)) * 8) % 8) + 8) % 8;
  const x = 120, y = 220, s = 201;
  c.save();
  c.clipRRect(Skia.RRectXY(Skia.XYWHRect(x + s * 0.038, y + s * 0.038, s * 0.924, s * 0.924), s * 0.462, s * 0.462), ClipOp.Intersect, true);
  image(c, blades, i * w, w, x, y, s, s, Skia.Paint());
  c.restore();
  const p = fill('#ffd9a6');
  for (const d of DRIPS) {
    const q = part(d.p + t * d.v * 0.8);
    if (q < 0.45) {
      const r = (1.5 * q) / 0.45 + 0.4;
      p.setAlphaf((q / 0.45) * 0.7);
      c.drawOval(Skia.XYWHRect(d.x - 1.1, 473 - r, 2.2, r * 2), p);
    } else {
      const z = (q - 0.45) / 0.55;
      p.setAlphaf(0.55 * (1 - z));
      c.drawRect(Skia.XYWHRect(d.x - 0.7, 474 + z * z * 170, 1.4, 5 + 8 * z), p);
    }
  }
}

/* ---------- crickets ---------- */

const FLIES = many(16, (i) => ({
  x: between(i + 4100, 10, 380), y: between(i + 4200, 330, 590), a: between(i + 4300, 9, 40), b: between(i + 4400, 6, 26),
  s: between(i + 4500, 0.1, 0.32), o: between(i + 4600, 0, 9), p: between(i + 4700, 3, 6.5),
}));
export function drawFireflies(c: SkCanvas, t: number): void {
  'worklet';
  const glow = Skia.Paint();
  glow.setBlendMode(BlendMode.Plus);
  glow.setShader(Skia.Shader.MakeRadialGradient(Skia.Point(0, 0), 1, ['#f4ffb8', 'rgba(214,240,96,0.9)', 'rgba(160,200,40,0.22)', 'rgba(120,170,20,0)'].map((k) => Skia.Color(k)), [0, 0.08, 0.3, 1], TileMode.Clamp));
  for (const f of FLIES) {
    const q = part((t + f.o) / f.p), light = q < 0.5 ? Math.pow(Math.sin(q * TAU), 2) : 0;
    if (light < 0.02) continue;
    const x = f.x + Math.sin(t * f.s + f.o) * f.a, y = f.y + Math.sin(t * f.s * 1.7 + f.o * 2) * f.b;
    c.save();
    c.translate(x, y);
    c.scale(13, 13);
    glow.setAlphaf(light);
    c.drawRect(Skia.XYWHRect(-1, -1, 2, 2), glow);
    c.restore();
    // Its reflection, drawn out by the water of the pond.
    const ry = 1236 - y;
    if (ry <= 640 || ry >= 844) continue;
    c.save();
    c.translate(x + Math.sin(t * 2 + ry) * 1.5, ry);
    c.scale(9, 16);
    glow.setAlphaf(light * 0.28);
    c.drawRect(Skia.XYWHRect(-1, -1, 2, 2), glow);
    c.restore();
  }
}
