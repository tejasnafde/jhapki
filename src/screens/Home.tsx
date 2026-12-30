import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdBanner } from '../AdBanner';
import { timeLeft } from '../engine';
import { MAX_SOUNDS, clock, left, names, shortNames } from '../logic';
import { EASE, OUT } from '../motion';
import { go, setPlaying, usePlayer, type State } from '../player';
import { House, PLACE } from '../scenes/House';
import { useStill } from '../scenes/clock';
import { SILENT_NOTE } from '../standins';
import { C, F } from '../theme';
import { Head, IconTap, PlayPause, T, Tap, useTick } from '../ui';

function headline({ on, settings }: State): readonly [string, string] {
  if (settings.firstRun) return ['Someone left the fan off.', 'Tap it.'];
  if (!on.length) return settings.endedAt != null ? [`Went quiet at ${clock(new Date(settings.endedAt))}.`, 'Everything is off.'] : ['The house is quiet.', 'Tap anything you want to hear.'];
  if (on.length === MAX_SOUNDS) return ['That is a full house.', 'Tap a lit one to put it out.'];
  return [`${names(on)}.`, on.length === 1 ? 'You can add two more.' : 'You can add one more.'];
}

/** What is playing, on the house screen. */
function Dock() {
  const on = usePlayer((s) => s.on), playing = usePlayer((s) => s.playing), timer = usePlayer((s) => s.timer), home = usePlayer((s) => s.view === 'home');
  const still = useStill(), up = on.length > 0, v = useSharedValue(up ? 1 : 0);
  useEffect(() => { v.value = still ? Number(up) : withTiming(Number(up), { duration: 450, easing: OUT }); }, [v, up, still]);
  const rise = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 14 }] }));
  useTick(1000, home && playing && timer != null);
  const to = timeLeft(), open = () => go('play');
  return (
    <Animated.View pointerEvents={up ? 'auto' : 'none'} importantForAccessibility={up ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!up} style={[{ height: 76, marginHorizontal: 12, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 20, backgroundColor: C.card }, rise]}>
      <Tap accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={() => setPlaying(!playing)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><PlayPause playing={playing} size={28} color={C.ink} /></Tap>
      <Tap accessibilityHint="Opens the playing screen" onPress={open} style={{ flex: 1, minHeight: 56, paddingHorizontal: 6, justifyContent: 'center' }}>
        <T numberOfLines={1} style={{ fontFamily: F.m }}>{on.length > 2 ? shortNames(on) : names(on)}</T>
        <T style={{ color: C.dim, fontSize: 14, lineHeight: 19, fontVariant: ['tabular-nums'] }}>{!playing ? 'Paused' : to != null ? `${left(to)} left` : 'All night'}</T>
      </Tap>
      <IconTap name="up" label="Open" onPress={open} />
    </Animated.View>
  );
}

export function Home() {
  const { top, bottom } = useSafeAreaInsets(), still = useStill();
  const state = usePlayer(), { view, on, cur, asleep } = state;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const w = Math.floor(Math.min(box.w, box.h * 0.75));

  // Opening the playing screen walks into the part of the house that makes the sound.
  const inside = view === 'play', v = useSharedValue(inside ? 1 : 0);
  useEffect(() => { v.value = withTiming(Number(inside), { duration: still ? 200 : 520, easing: EASE }); }, [v, inside, still]);
  const zoom = useAnimatedStyle(() => ({ opacity: 1 - v.value, transform: [{ scale: still ? 1 : 1 + v.value * 1.7 }] }), [still]);
  const [ax, ay] = PLACE[on[cur] ?? 'fan'].at;

  const [title, line] = headline(state), here = view === 'home';
  return (
    <View pointerEvents={here ? 'auto' : 'none'} importantForAccessibility={here ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!here} style={[StyleSheet.absoluteFill, { backgroundColor: C.black, paddingTop: top, paddingBottom: bottom }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', minHeight: 88, paddingTop: 12, paddingLeft: 24, paddingRight: 10, zIndex: 2 }}>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, paddingTop: 4 }}>
          <Head>{title}</Head>
          <T style={{ color: C.dim, marginTop: 2 }}>{line}</T>
        </View>
        <IconTap name="bookmark" label="Saved mixes" onPress={() => go('saved')} />
        <IconTap name="settings" label="Settings" onPress={() => go('settings')} />
      </View>
      {SILENT_NOTE ? <T style={{ paddingHorizontal: 24, fontSize: 14, lineHeight: 19, color: C.gold }}>{SILENT_NOTE}</T> : null}
      <Animated.View onLayout={({ nativeEvent: { layout } }) => setBox({ w: layout.width, h: layout.height })} style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', transformOrigin: [`${ax / 3.9}%`, `${ay / 5.2}%`, 0] }, zoom]}>
        {w > 0 ? <House w={w} sides={box.w > box.h * 0.76} moving={here && !asleep} /> : null}
      </Animated.View>
      <Dock />
      <AdBanner />
    </View>
  );
}
