// Times one feature (here: a night of sound) from start to finish or to the moment it is left.
import { track, type EventParams, type Screen } from './events';

type Started = EventParams<'feature_started'>;
let now: { params: Started; at: number } | null = null;

const seconds = (at: number) => Math.round((Date.now() - at) / 1000);

export function startFeature(params: Started): void {
  now = { params, at: Date.now() };
  track('feature_started', params);
}

/** Something about it changed after it began: more sounds, or a timer. */
export function updateFeature(params: Partial<Started>): void {
  if (now) now.params = { ...now.params, ...params };
}

export function finishFeature(): void {
  if (!now) return;
  track('feature_finished', { ...now.params, seconds: seconds(now.at) });
  now = null;
}

/** Does nothing when no feature is running, so it is safe to call on every way out. */
export function abandonFeature(where: Screen): void {
  if (!now) return;
  track('feature_abandoned', { ...now.params, where, seconds: seconds(now.at) });
  now = null;
}
