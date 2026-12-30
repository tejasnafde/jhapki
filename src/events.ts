// The ONE list of analytics events. Add an event here before you track it.
// A value is a number, a boolean, or a word from a fixed list, so text a person typed cannot be sent.
// This file has no native imports. telemetry.ts sends the events.

const NUM = 'number' as const;
const BOOL = 'boolean' as const;
type Kind = typeof NUM | typeof BOOL | readonly string[];

// --- This app's lists. Another app changes only this part. ---
export const SCREENS = ['home', 'play', 'saved', 'settings', 'sources', 'volumes', 'timer', 'save', 'noads', 'mail'] as const;
/** What people do in this app: one night runs from the first sound until all of them are off. */
export const FEATURES = ['night'] as const;
export const SETTINGS = ['fade', 'dark', 'after_call', 'alongside', 'still'] as const;
export const AD_PLACEMENTS = ['house'] as const;
export const SOUNDS = ['fan', 'rain', 'train', 'cooler', 'crickets'] as const;
/** Sent with every feature event. A name that ends in ? is optional. */
const FEATURE_PARAMS = { sounds: NUM, 'minutes?': NUM } as const;
const APP_EVENTS = {
  sound_on: { sound: SOUNDS },
  take_changed: { sound: SOUNDS, take: NUM },
  timer_set: { minutes: NUM },
  mix_saved: { sounds: NUM },
  mix_loaded: { kind: ['own', 'starter'], sounds: NUM },
  sound_held: { why: ['other', 'plug'] },
  sound_failed: { at: ['clip', 'output'] },
} as const;

// --- The same in every app. ---
const EVENTS = {
  app_open: {},
  screen_view: { screen: SCREENS },
  feature_started: { feature: FEATURES, ...FEATURE_PARAMS },
  feature_finished: { feature: FEATURES, seconds: NUM, ...FEATURE_PARAMS },
  feature_abandoned: { feature: FEATURES, where: SCREENS, seconds: NUM, ...FEATURE_PARAMS },
  settings_changed: { setting: SETTINGS, 'on?': BOOL, 'num?': NUM },
  ad_shown: { placement: AD_PLACEMENTS },
  ad_failed: { placement: AD_PLACEMENTS, at: ['load', 'show'] },
  ad_closed: { placement: AD_PLACEMENTS },
  noads_viewed: {},
  noads_started: {},
  noads_bought: {},
  noads_cancelled: {},
  noads_pending: {},
  noads_failed: { step: ['buy', 'restore'], reason: ['error', 'not_owned', 'no_store'] },
  noads_restored: {},
  feedback_opened: {},
  problem_report_opened: {},
  review_prompt_asked: {},
  error_shown: { screen: SCREENS },
  ...APP_EVENTS,
} as const satisfies Record<string, Record<string, Kind>>;

type ValueOf<K> = K extends typeof NUM ? number : K extends typeof BOOL ? boolean : K extends readonly (infer S)[] ? S : never;
type ParamsOf<S> =
  & { [K in keyof S as K extends `${string}?` ? never : K]: ValueOf<S[K]> }
  & { [K in keyof S as K extends `${infer N}?` ? N : never]?: ValueOf<S[K]> };

export type Screen = (typeof SCREENS)[number];
export type Feature = (typeof FEATURES)[number];
export type EventName = keyof typeof EVENTS;
export type EventParams<E extends EventName> = ParamsOf<(typeof EVENTS)[E]>;
type EventArgs<E extends EventName> = keyof (typeof EVENTS)[E] extends never ? [] : [EventParams<E>];

/**
 * The check at run time, behind the types: only listed names and values pass, anything else is dropped.
 * Null for an event that is not in the list. Booleans become 1 or 0, since Analytics takes only numbers and text.
 */
export function clean(name: string, params: unknown): Record<string, string | number> | null {
  if (!Object.hasOwn(EVENTS, name)) return null;
  const spec = (EVENTS as Record<string, Record<string, Kind>>)[name] ?? {};
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries((params ?? {}) as Record<string, unknown>)) {
    const kind: Kind | undefined = spec[key] ?? spec[`${key}?`];
    if (kind === NUM && typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (kind === BOOL && typeof value === 'boolean') out[key] = value ? 1 : 0;
    else if (typeof kind === 'object' && typeof value === 'string' && kind.includes(value)) out[key] = value;
  }
  return out;
}

type Sink = (name: EventName, params: Record<string, string | number>) => void;
let sink: Sink | null = null;
export function setSink(s: Sink | null): void {
  sink = s;
}

export function track<E extends EventName>(name: E, ...args: EventArgs<E>): void {
  const params = clean(name, (args as readonly unknown[])[0]);
  if (!params || !sink) return;
  try {
    sink(name, params);
  } catch {
    // analytics must never break the app
  }
}
