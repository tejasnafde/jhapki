// App state and everything a tap can do. The engine makes the sound; this decides what should be heard.
import { create } from 'zustand';
import * as engine from './engine';
import { track, type Screen } from './events';
import { abandonFeature, finishFeature, startFeature, updateFeature } from './feature';
import { KEYS, MAX_SOUNDS, NAME_MAX, clampVol, clock, fadeSeconds, names, readMix, reviewDue, shortNames, type Key, type Mix } from './logic';
import { askForReview } from './review';
import { STARTERS, TAKE_COUNT, clipOf } from './sounds';
import { getJSON, setJSON } from './storage';
import { recordError } from './telemetry';

export type View = 'home' | 'play' | 'saved' | 'settings' | 'sources';
export type SheetName = 'volumes' | 'timer' | 'save' | 'noads' | 'mail';

export interface Settings {
  /** Minutes the last part of the timer takes to go quiet. */
  fade: number;
  /** Seconds without a touch before the playing screen goes black. */
  dark: number;
  afterCall: boolean;
  alongside: boolean;
  /** null follows the phone's own reduced motion setting. */
  still: boolean | null;
  /** The user bought "no ads". Kept here so it also holds offline; the store is asked again on every start. */
  noAds: boolean;
  firstRun: boolean;
  /** Timers that ran to the end since install, when the last one ended, and whether the rating card was asked for. */
  nights: number;
  endedAt: number | null;
  askedReview: boolean;
}
const DEFAULTS: Settings = { fade: 5, dark: 30, afterCall: true, alongside: false, still: null, noAds: false, firstRun: true, nights: 0, endedAt: null, askedReview: false };

/** How the user last set each sound, so it comes back the same way. */
interface Dials { vol: Record<Key, number>; take: Record<Key, number>; speed: number }

function readDials(): Dials {
  const raw = getJSON<Partial<Dials>>('dials', {});
  const vol = {} as Dials['vol'], take = {} as Dials['take'];
  for (const k of KEYS) {
    vol[k] = clampVol(Number(raw.vol?.[k] ?? 0.7));
    const t = raw.take?.[k] ?? 0;
    take[k] = Number.isInteger(t) && t >= 0 && t < TAKE_COUNT[k] ? t : 0;
  }
  return { vol, take, speed: Number.isInteger(raw.speed) && raw.speed! >= 1 && raw.speed! <= 5 ? raw.speed! : 3 };
}
function readSaved(): Mix[] {
  const raw = getJSON<unknown>('saved', []);
  return Array.isArray(raw) ? raw.map((m) => readMix(m, TAKE_COUNT)).filter((m): m is Mix => m !== null) : [];
}

export interface State extends Dials {
  view: View;
  sheet: SheetName | null;
  on: Key[];
  playing: boolean;
  /** Which of the lit sounds the playing screen shows. */
  cur: number;
  /** Seconds the timer was set for; null without a timer. engine.timeLeft() has the time to go. */
  timer: number | null;
  hold: engine.Hold | null;
  /** The black screen. */
  asleep: boolean;
  toast: { text: string; id: number } | null;
  saved: Mix[];
  settings: Settings;
  /** The store's own price text; null while the store has not answered. */
  price: string | null;
  /** Google's consent answer allows ads and the ads code has started. */
  adsReady: boolean;
}

export const usePlayer = create<State>(() => ({
  ...readDials(),
  view: 'home', sheet: null, on: [], playing: false, cur: 0, timer: null, hold: null, asleep: false, toast: null,
  saved: readSaved(), settings: { ...DEFAULTS, ...getJSON<Partial<Settings>>('settings', {}) }, price: null, adsReady: false,
}));
const get = usePlayer.getState, set = usePlayer.setState;

/* ---------- helpers ---------- */

export function say(text: string): void {
  set((s) => ({ toast: { text, id: (s.toast?.id ?? 0) + 1 } }));
}
export function saveSettings(p: Partial<Settings>): void {
  const settings = { ...get().settings, ...p };
  setJSON('settings', settings);
  set({ settings });
}
function keepDials(): void {
  const { vol, take, speed } = get();
  setJSON('dials', { vol, take, speed });
}
const clip = (k: Key) => { const s = get(); return clipOf(k, s.take[k], s.speed); };
export const screenNow = (): Screen => get().sheet ?? get().view;

/** Quiet by when, for the lock screen. It stays true without updates, unlike "28 min left". */
function nightLine(): string {
  const s = get(), to = engine.timeLeft();
  if (!s.playing) return 'Paused';
  return to == null ? 'All night' : `Quiet by ${clock(new Date(Date.now() + to * 1000))}`;
}
const ART: Record<Key, number> = {
  fan: require('../assets/lock/fan.jpg'), rain: require('../assets/lock/rain.jpg'), train: require('../assets/lock/train.jpg'),
  cooler: require('../assets/lock/cooler.jpg'), crickets: require('../assets/lock/crickets.jpg'),
};
function tellLockScreen(): void {
  const s = get(), k = s.on[s.cur] ?? s.on[0];
  if (k) void engine.showNowPlaying({ title: names(s.on), line: nightLine(), art: ART[k], playing: s.playing, total: s.timer ?? 0 });
}

/** Plays, and shows Play again if the phone refused. */
async function run(secs: number): Promise<void> {
  engine.setAlongside(get().settings.alongside);
  set({ playing: true, hold: null });
  // On false, onStopped below has already changed the state.
  if (await engine.play(secs)) tellLockScreen();
}

/* ---------- moving around ---------- */

export function go(view: View): void {
  if (view !== get().view) track('screen_view', { screen: view });
  set({ view, sheet: null, asleep: false });
}
export function openSheet(sheet: SheetName): void {
  track('screen_view', { screen: sheet });
  if (sheet === 'noads') track('noads_viewed');
  set({ sheet });
}
export function closeSheet(): void {
  set({ sheet: null });
}
export function sleep(): void {
  set({ asleep: true });
}
/** A touch on the black screen. After the night has ended there is nothing to go back to but the house. */
export function wake(): void {
  if (get().on.length) set({ asleep: false });
  else go('home');
}
/** Android's back button. False lets the phone close the app. */
export function back(): boolean {
  const s = get();
  if (s.sheet) closeSheet();
  else if (s.asleep) wake();
  else if (s.view === 'sources') go('settings');
  else if (s.view !== 'home') go('home');
  else return false;
  return true;
}
export function show(cur: number): void {
  const s = get();
  set({ cur: Math.max(0, Math.min(s.on.length - 1, cur)) });
  tellLockScreen();
}

/* ---------- sounds ---------- */

/** A new night: the first-run hint and last night's "Went quiet at" line are over. */
function begin(): void {
  const { settings } = get();
  if (settings.firstRun || settings.endedAt != null) saveSettings({ firstRun: false, endedAt: null });
}

function off(k: Key): void {
  engine.stop(k);
  const s = get(), gone = s.on.indexOf(k), on = s.on.filter((x) => x !== k);
  set({ on, cur: Math.max(0, Math.min(on.length - 1, gone >= 0 && gone < s.cur ? s.cur - 1 : s.cur)) });
}
function allOff(silent: boolean): void {
  engine.finish(silent);
  set({ on: [], playing: false, timer: null, hold: null, cur: 0 });
}

export function toggle(k: Key): void {
  const s = get();
  if (s.on.includes(k)) {
    if (s.on.length === 1) {
      abandonFeature(screenNow());
      allOff(false);
      if (get().view === 'play') go('home');
    } else {
      off(k);
      updateFeature({ sounds: get().on.length });
      tellLockScreen();
    }
    return;
  }
  if (s.on.length >= MAX_SOUNDS) return say('Three at a time. Tap a lit one to put it out.');
  const first = s.on.length === 0;
  set({ on: [...s.on, k] });
  begin();
  engine.start(k, clip(k), s.vol[k]);
  track('sound_on', { sound: k });
  if (first) startFeature({ feature: 'night', sounds: 1 });
  else updateFeature({ sounds: get().on.length });
  void run(0.8);
}

export function setPlaying(playing: boolean, secs = 0.8): void {
  if (!get().on.length) return;
  if (playing) {
    void run(secs);
    return;
  }
  engine.pause();
  set({ playing: false });
  tellLockScreen();
}
/** While a finger is down, `keep` is false: the sound follows, and storage is written once at the end. */
export function setVolume(k: Key, v: number, keep: boolean): void {
  const vol = clampVol(v);
  engine.volume(k, vol);
  set((s) => ({ vol: { ...s.vol, [k]: vol } }));
  if (keep) keepDials();
}
export function setTake(k: Key, take: number): void {
  const s = get();
  if (take === s.take[k]) return;
  set({ take: { ...s.take, [k]: take } });
  engine.change(k, clip(k));
  track('take_changed', { sound: k, take });
  keepDials();
}
export function setSpeed(speed: number): void {
  if (speed === get().speed) return;
  set({ speed });
  engine.change('fan', clip('fan'));
  keepDials();
}

/* ---------- mixes ---------- */

export function saveMix(typed: string): void {
  const s = get(), name = typed.trim().slice(0, NAME_MAX) || shortNames(s.on);
  const pick = (o: Record<Key, number>) => Object.fromEntries(s.on.map((k) => [k, o[k]]));
  const mix: Mix = { name, on: [...s.on], vol: pick(s.vol), take: pick(s.take), ...(s.on.includes('fan') ? { speed: s.speed } : {}) };
  const saved = [mix, ...s.saved];
  setJSON('saved', saved);
  set({ saved, sheet: null });
  track('mix_saved', { sounds: mix.on.length });
  say(`${name} saved.`);
}
export function deleteMix(i: number): void {
  const s = get(), gone = s.saved[i];
  if (!gone) return;
  const saved = s.saved.filter((_, j) => j !== i);
  setJSON('saved', saved);
  set({ saved });
  say(`${gone.name} deleted.`);
}
export function loadMix(kind: 'own' | 'starter', i: number): void {
  const m = (kind === 'own' ? get().saved : STARTERS)[i];
  if (!m) return;
  const before = get(), first = before.on.length === 0;
  for (const k of before.on) if (!m.on.includes(k)) engine.stop(k);
  set({ on: [...m.on], cur: 0, vol: { ...before.vol, ...m.vol }, take: { ...before.take, ...m.take }, speed: m.speed ?? before.speed });
  const s = get();
  for (const k of m.on) {
    if (!before.on.includes(k)) {
      engine.start(k, clip(k), s.vol[k]);
      continue;
    }
    engine.volume(k, s.vol[k], 0.6);
    if (s.take[k] !== before.take[k] || (k === 'fan' && s.speed !== before.speed)) engine.change(k, clip(k));
  }
  keepDials();
  begin();
  track('mix_loaded', { kind, sounds: m.on.length });
  if (first) startFeature({ feature: 'night', sounds: m.on.length });
  else updateFeature({ sounds: m.on.length });
  void run(1.5);
  go('play');
}

/* ---------- the timer ---------- */

export function lightCoil(minutes: number): void {
  const total = minutes * 60;
  engine.setTimer({ total, fade: fadeSeconds(get().settings.fade, total) });
  set({ timer: total, sheet: null });
  track('timer_set', { minutes });
  updateFeature({ minutes });
  tellLockScreen();
}
export function allNight(): void {
  engine.setTimer(null);
  set({ timer: null, sheet: null });
  updateFeature({ minutes: undefined });
  tellLockScreen();
}
export function setFade(fade: number): void {
  saveSettings({ fade });
  const { timer } = get();
  if (timer != null) engine.setFade(fadeSeconds(fade, timer));
  track('settings_changed', { setting: 'fade', num: fade });
}
export function setAlongside(on: boolean): void {
  saveSettings({ alongside: on });
  engine.setAlongside(on);
  track('settings_changed', { setting: 'alongside', on });
}

/* ---------- things that happen on their own ---------- */

function finishNight(): void {
  finishFeature();
  allOff(true);
  const s = get();
  saveSettings({ nights: s.settings.nights + 1, endedAt: Date.now() });
  // Nothing may light up now: the black screen stays, and a touch leads to the house.
  set({ sheet: null, asleep: s.view === 'play' });
}

engine.setHandlers({
  onNightOver: finishNight,
  onHeld: (why) => {
    // Whoever is looking at the black screen now should see why it stopped.
    set({ playing: false, hold: why, asleep: false });
    track('sound_held', { why });
    tellLockScreen();
  },
  onFree: () => {
    const s = get();
    if (s.hold !== 'other' || !s.on.length || !s.settings.afterCall) return engine.stayQuiet();
    void run(5);
    say('Coming back slowly.');
  },
  onRemote: (play) => setPlaying(play),
  onDismissed: () => {
    abandonFeature(screenNow());
    allOff(false);
    if (get().view === 'play') go('home');
  },
  onClipFailed: (k, err) => {
    recordError(err, screenNow());
    track('sound_failed', { at: 'clip' });
    if (get().on.includes(k)) toggle(k);
    say('That recording did not load.');
  },
  onStopped: (err) => {
    recordError(err, screenNow());
    track('sound_failed', { at: 'output' });
    set({ playing: false });
    tellLockScreen();
    say('The sound could not start. Tap play to try again.');
  },
});

/** Called when the app comes to the front. */
export function onFront(): void {
  const s = get(), { settings } = s;
  if (!reviewDue({ nights: settings.nights, asked: settings.askedReview, endedAt: settings.endedAt, playing: s.playing, now: new Date() })) return;
  if (s.view !== 'home') return;
  saveSettings({ askedReview: true });
  void askForReview();
}
