// Plays the loops and mixes them (react-native-audio-api, the Web Audio model). It knows nothing about screens.
//
//   recording -> its fade -> its volume -> play and pause -> the night's fade -> limiter -> phone
//
// With the phone locked, Android stops the timers of JavaScript code. So nothing here waits with setTimeout: every
// fade is handed to the audio thread in advance, and "do this later" is a silent source that ends at that time.
import {
  AudioContext, AudioManager, PlaybackNotificationManager,
  type AudioBuffer, type AudioBufferSourceNode, type AudioParam, type ConstantSourceNode, type GainNode, type PlaybackNotificationInfo,
} from 'react-native-audio-api';
import { Image, Platform } from 'react-native';
import { HEADROOM, crossfade, gainOf, isWorn, limiterCurve, nightPoints, valueAt, type Key, type Point } from './logic';
import { LOOP_FROM, type Clip } from './sounds';

/** Why the sound stopped without the user asking. */
export type Hold = 'other' | 'plug';
export interface Handlers {
  /** The timer reached its end. The fade has already finished. */
  onNightOver: () => void;
  onHeld: (why: Hold) => void;
  /** The call or other sound is over and the phone says playing may go on. */
  onFree: () => void;
  onRemote: (play: boolean) => void;
  /** The user swiped the player away from the notifications. */
  onDismissed: () => void;
  onClipFailed: (k: Key, err: unknown) => void;
  onStopped: (err: unknown) => void;
}
export interface NowPlaying { title: string; line: string; art: number; playing: boolean; total: number }

/** A gain whose value is always known, because everything it was told to do is kept. */
class Level {
  private line: Point[];
  constructor(private param: AudioParam, start: number) {
    param.value = start;
    this.line = [[0, start]];
  }
  now(t: number): number {
    return valueAt(this.line, t);
  }
  go(t: number, points: readonly Point[]): void {
    const from = this.now(t);
    this.param.cancelScheduledValues(t);
    this.param.setValueAtTime(from, t);
    for (const [at, v] of points) this.param.linearRampToValueAtTime(v, at);
    this.line = [[t, from], ...points];
  }
  set(t: number, v: number): void {
    this.param.cancelScheduledValues(t);
    this.param.setValueAtTime(v, t);
    this.line = [[t, v]];
  }
}

interface Voice { src: AudioBufferSourceNode; fade: Level }
interface Channel { gain: GainNode; level: Level; voice: Voice | null; want: Clip }
interface Graph { ctx: AudioContext; play: Level; night: Level; input: GainNode }

let h: Handlers | null = null;
let g: Graph | null = null;
const channels = new Map<Key, Channel>();
const buffers = new Map<number, Promise<AudioBuffer>>();

let playing = false;
/** Goes up with every play, pause and stop, so an answer that arrives late is ignored. */
let turn = 0;
let alongside = false;
/** Something outside took the sound; the context must be stopped and started again before it plays. */
let stale = false;
let listening = false;
/** The lock screen player loses its buttons each time it is hidden. */
let controls = false;
let shown: PlaybackNotificationInfo = {};
let worn = 0;
let failedAt = 0;

/** left counts only while playing. endAt is on the audio clock and stands still when the sound does. */
let timer: { total: number; left: number; fade: number } | null = null;
let endAt = 0;
let nightAlarm: ConstantSourceNode | null = null;
let restAlarm: ConstantSourceNode | null = null;

export function setHandlers(handlers: Handlers): void {
  h = handlers;
}

function graph(): Graph {
  if (g) return g;
  const ctx = new AudioContext({ latencyHint: 'playback' });
  const input = ctx.createGain(), night = ctx.createGain(), room = ctx.createGain(), limiter = ctx.createWaveShaper();
  room.gain.value = 1 / HEADROOM;
  limiter.curve = limiterCurve();
  input.connect(night);
  night.connect(room);
  room.connect(limiter);
  limiter.connect(ctx.destination);
  ctx.onerror = onDriverError;
  g = { ctx, input, play: new Level(input.gain, 0), night: new Level(night.gain, 1) };
  listen();
  return g;
}

/** Calls back on the audio clock, which keeps running with the phone locked. */
function alarm(at: number, fn: () => void): ConstantSourceNode {
  const { ctx } = graph();
  const s = ctx.createConstantSource();
  s.offset.value = 0;
  s.connect(ctx.destination);
  s.onended = () => { s.onended = null; s.disconnect(); fn(); };
  s.start();
  s.stop(at);
  return s;
}
function cancel(s: ConstantSourceNode | null): null {
  if (s) {
    s.onended = () => s.disconnect();
    s.stop();
  }
  return null;
}

/* ---------- recordings ---------- */

function load(file: number): Promise<AudioBuffer> {
  let b = buffers.get(file);
  if (!b) {
    b = graph().ctx.decodeAudioData(file);
    buffers.set(file, b);
    b.catch(() => buffers.delete(file));
  }
  return b;
}
/** A decoded recording takes about 17 MB, so only the ones in use are kept. */
function dropUnused(): void {
  const used = new Set([...channels.values()].map((c) => c.want.file));
  for (const file of buffers.keys()) if (!used.has(file)) buffers.delete(file);
}

/** Brings a recording in, over the one that plays now if there is one. */
async function bringIn(k: Key, c: Channel, clip: Clip): Promise<void> {
  c.want = clip;
  let buffer: AudioBuffer;
  try {
    buffer = await load(clip.file);
  } catch (err) {
    if (channels.get(k) === c && c.want === clip) h?.onClipFailed(k, err);
    return;
  }
  if (channels.get(k) !== c || c.want !== clip) return;
  const { ctx } = graph(), t = ctx.currentTime, secs = c.voice ? 1.6 : 2;
  const src = ctx.createBufferSource(), fadeNode = ctx.createGain();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = LOOP_FROM;
  src.loopEnd = LOOP_FROM + clip.len;
  src.playbackRate.value = clip.rate;
  src.connect(fadeNode);
  fadeNode.connect(c.gain);
  const fade = new Level(fadeNode.gain, 0);
  src.onended = () => { src.onended = null; src.disconnect(); fadeNode.disconnect(); };
  src.start(t, LOOP_FROM);
  fade.go(t, crossfade('in', 1, t, secs));
  if (c.voice) {
    const old = c.voice;
    old.fade.go(t, crossfade('out', old.fade.now(t), t, secs));
    old.src.stop(t + secs + 0.2);
  }
  c.voice = { src, fade };
  dropUnused();
  // Starting a source wakes the context, also when the user only changed something while paused.
  if (!playing) restIn(secs + 0.5);
}

export function start(k: Key, clip: Clip, vol: number): void {
  if (channels.has(k)) return;
  const { ctx, input } = graph(), gain = ctx.createGain();
  gain.connect(input);
  const c: Channel = { gain, level: new Level(gain.gain, gainOf(vol)), voice: null, want: clip };
  channels.set(k, c);
  void bringIn(k, c, clip);
}
/** Another recording, or the same one at another speed. */
export function change(k: Key, clip: Clip): void {
  const c = channels.get(k);
  if (c) void bringIn(k, c, clip);
}
export function volume(k: Key, vol: number, secs = 0.12): void {
  const c = channels.get(k);
  if (!c || !g) return;
  const t = g.ctx.currentTime;
  c.level.go(t, [[t + secs, gainOf(vol)]]);
}
export function stop(k: Key): void {
  const c = channels.get(k);
  if (!c || !g) return;
  channels.delete(k);
  const t = g.ctx.currentTime;
  c.level.go(t, [[t + 0.9, 0]]);
  if (c.voice) {
    const { src } = c.voice, { onended } = src;
    src.onended = (e) => { onended?.(e); c.gain.disconnect(); };
    src.stop(t + 1);
  } else {
    c.gain.disconnect();
  }
  dropUnused();
}

/* ---------- play and pause ---------- */

function session(): void {
  if (Platform.OS === 'ios') {
    AudioManager.setSystemOptions({ ios: { category: 'playback', mode: 'default', options: alongside ? ['mixWithOthers'] : [] } });
    AudioManager.observeAudioInterruptions(true);
  } else if (alongside) {
    // Android: asking for the sound would stop other apps, so with "play along" on, it does not ask.
    AudioManager.observeAudioInterruptions(false);
  } else {
    AudioManager.observeAudioInterruptions('gain');
  }
}

/** Starts or goes on. False when the phone did not allow it, for example during a call. */
export async function play(secs: number): Promise<boolean> {
  const { ctx, play: level } = graph(), mine = ++turn;
  restAlarm = cancel(restAlarm);
  if (playing) keepLeft();
  else session();
  try {
    if (stale) await ctx.suspend();
    if (mine !== turn) return true;
    await ctx.resume();
    stale = false;
  } catch (err) {
    if (mine === turn) {
      keepLeft();
      playing = false;
      h?.onStopped(err);
    }
    return false;
  }
  if (mine !== turn) return true;
  playing = true;
  const t = ctx.currentTime;
  level.go(t, [[t + secs, 1]]);
  night();
  countWorn();
  return true;
}

/** Fades out and then lets the phone rest. The timer keeps the time it had left. */
export function pause(): void {
  if (!g) return;
  turn++;
  keepLeft();
  playing = false;
  const t = g.ctx.currentTime;
  g.play.go(t, [[t + 0.5, 0]]);
  restIn(0.7);
}
function restIn(secs: number): void {
  if (!g) return;
  const { ctx } = g, mine = turn;
  restAlarm = cancel(restAlarm);
  restAlarm = alarm(ctx.currentTime + secs, () => {
    restAlarm = null;
    if (mine === turn && !playing) void ctx.suspend().catch(() => {});
  });
}

/** Silent now, without a fade: headphones came out, or a call has already taken the sound. */
function cut(rest: boolean): void {
  if (!g) return;
  turn++;
  keepLeft();
  playing = false;
  g.play.set(g.ctx.currentTime, 0);
  if (rest) void g.ctx.suspend().catch(() => {});
}

/** Everything off. The sounds fade first unless the night is already silent. */
export function finish(silent: boolean): void {
  if (!g) return;
  turn++;
  playing = false;
  timer = null;
  nightAlarm = cancel(nightAlarm);
  for (const k of [...channels.keys()]) stop(k);
  if (silent) g.play.set(g.ctx.currentTime, 0);
  restIn(silent ? 0.05 : 1.2);
  AudioManager.observeAudioInterruptions(false);
  controls = false;
  void PlaybackNotificationManager.hide().catch(() => {});
}

/* ---------- the timer ---------- */

/** Seconds to go, or null without a timer. Stands still while paused. */
export function timeLeft(): number | null {
  if (!timer) return null;
  return playing && g ? Math.max(0, endAt - g.ctx.currentTime) : timer.left;
}
function keepLeft(): void {
  if (timer) timer.left = timeLeft() ?? timer.left;
  nightAlarm = cancel(nightAlarm);
}
export function setTimer(t: { total: number; fade: number } | null): void {
  timer = t ? { total: t.total, left: t.total, fade: t.fade } : null;
  if (playing) night();
}
export function setFade(fade: number): void {
  if (!timer) return;
  if (playing) keepLeft();
  timer.fade = fade;
  if (playing) night();
}
/** Gives the audio thread the rest of the night. Called on every play, and when the timer changes. */
function night(): void {
  if (!g) return;
  const t = g.ctx.currentTime;
  nightAlarm = cancel(nightAlarm);
  if (!timer) {
    g.night.go(t, [[t + 0.8, 1]]);
    return;
  }
  endAt = t + timer.left;
  g.night.go(t, nightPoints(timer.left, timer.fade, t));
  nightAlarm = alarm(endAt + 0.05, () => { nightAlarm = null; h?.onNightOver(); });
}

/* ---------- calls, other apps, headphones, the lock screen ---------- */

export function setAlongside(on: boolean): void {
  if (alongside === on) return;
  alongside = on;
  if (playing) session();
}

/** Counts what is worn while it plays, so a watch or a speaker dropping off does not stop the sound. */
function countWorn(): void {
  AudioManager.getDevicesInfo()
    .then((d) => { worn = (Platform.OS === 'ios' ? d.currentOutputs : d.availableOutputs).filter((o) => isWorn(o.category)).length; })
    .catch(() => {});
}

function listen(): void {
  if (listening) return;
  listening = true;
  AudioManager.addSystemEventListener('interruption', (e) => {
    if (e.type === 'began') {
      if (!playing) return;
      stale = true;
      // iPhone has already stopped the sound, and reports the end of a call only if the context was not suspended.
      if (Platform.OS === 'ios') cut(false);
      else pause();
      h?.onHeld('other');
    } else if (e.shouldResume) {
      h?.onFree();
    } else if (!playing && g) {
      void g.ctx.suspend().catch(() => {});
    }
  });
  AudioManager.addSystemEventListener('routeChange', (e) => {
    if (e.reason === 'NewDeviceAvailable') countWorn();
    if (e.reason !== 'OldDeviceUnavailable' || !worn) return;
    const was = playing;
    countWorn();
    if (!was) return;
    cut(true);
    h?.onHeld('plug');
  });
  PlaybackNotificationManager.addEventListener('playbackNotificationPlay', () => h?.onRemote(true));
  PlaybackNotificationManager.addEventListener('playbackNotificationPause', () => h?.onRemote(false));
  PlaybackNotificationManager.addEventListener('playbackNotificationDismissed', () => h?.onDismissed());
}
/** Leave the sound off after a call: the user turned "Come back after a call" off. */
export function stayQuiet(): void {
  if (!playing && g) void g.ctx.suspend().catch(() => {});
}

/** The phone dropped our sound output. Start it once more; a second failure within ten seconds is reported instead. */
function onDriverError(): void {
  if (!playing) return;
  const again = Date.now() - failedAt > 10_000;
  failedAt = Date.now();
  keepLeft();
  playing = false;
  if (again) void play(1);
  else h?.onStopped(new Error('The audio output stopped twice'));
}

const picture = (file: number) => ({ uri: Image.resolveAssetSource(file)?.uri ?? '' }); // a bundled picture always has one
/** The player on the lock screen and in the notifications. With a timer, its line shows the night going by on its own. */
export async function showNowPlaying(n: NowPlaying): Promise<void> {
  const to = timeLeft();
  const info: PlaybackNotificationInfo = {
    title: n.title,
    artist: n.line,
    album: 'Jhapki',
    artwork: picture(n.art),
    androidSmallIcon: picture(require('../assets/notification.png')),
    duration: to == null ? 0 : n.total,
    elapsedTime: to == null ? 0 : n.total - to,
    speed: 1,
    state: n.playing ? 'playing' : 'paused',
  };
  shown = info;
  try {
    await PlaybackNotificationManager.show(info);
    if (controls) return;
    controls = true;
    await PlaybackNotificationManager.enableControl('play', true);
    await PlaybackNotificationManager.enableControl('pause', true);
    // The buttons only reach Android's media session, and so headsets and Android 13, with the next update.
    if (controls) await PlaybackNotificationManager.show(shown);
  } catch {
    // no player on the lock screen; the sound itself is not affected
  }
}
