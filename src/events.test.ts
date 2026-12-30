import { afterEach, describe, expect, it, vi } from 'vitest';
import { clean, setSink, track } from './events';
import { abandonFeature, finishFeature, startFeature, updateFeature } from './feature';

const sent = () => {
  const list: [string, Record<string, string | number>][] = [];
  setSink((name, params) => { list.push([name, params]); });
  return list;
};
afterEach(() => { setSink(null); vi.useRealTimers(); });

describe('events accept no free text', () => {
  it('drops a string that is not in the fixed list', () => {
    expect(clean('screen_view', { screen: 'home' })).toEqual({ screen: 'home' });
    expect(clean('screen_view', { screen: 'Rohit' })).toEqual({});
    expect(clean('mix_saved', { sounds: 2, name: 'Goa trip' })).toEqual({ sounds: 2 });
  });
  it('drops text in a number or boolean, and names that are not listed', () => {
    expect(clean('timer_set', { minutes: '45' })).toEqual({});
    expect(clean('timer_set', { minutes: Number.NaN })).toEqual({});
    expect(clean('settings_changed', { setting: 'still', on: 'yes' })).toEqual({ setting: 'still' });
    expect(clean('typed_name', { screen: 'home' })).toBeNull();
    expect(clean('toString', {})).toBeNull();
  });
  it('track sends only what passed the check', () => {
    const list = sent();
    // @ts-expect-error a free string is a type error too
    track('screen_view', { screen: 'Rohit' });
    track('settings_changed', { setting: 'alongside', on: true });
    expect(list).toEqual([['screen_view', {}], ['settings_changed', { setting: 'alongside', on: 1 }]]);
  });
});

describe('the timing of a night', () => {
  it('sends one end for each start, with the seconds and the latest values', () => {
    vi.useFakeTimers();
    const list = sent();
    startFeature({ feature: 'night', sounds: 1 });
    updateFeature({ sounds: 2, minutes: 45 });
    vi.advanceTimersByTime(12_000);
    abandonFeature('home');
    abandonFeature('home');
    finishFeature();
    expect(list.map(([name]) => name)).toEqual(['feature_started', 'feature_abandoned']);
    expect(list[1]![1]).toEqual({ feature: 'night', sounds: 2, minutes: 45, where: 'home', seconds: 12 });
  });
});
