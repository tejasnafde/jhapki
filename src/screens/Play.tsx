import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeInUp, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { timeLeft } from '../engine';
import { COIL, COIL_POINTS, NAMES, clock, coilPart, coilPath, fadeSeconds, left, names, nightLevel, speedAt, type Key } from '../logic';
import { EASE, OUT } from '../motion';
import { go, openSheet, setPlaying, setSpeed, setTake, show, sleep, usePlayer, wake } from '../player';
import { Room } from '../scenes/Room';
import { artFile } from '../scenes/art';
import { useStill } from '../scenes/clock';
import { TAKES } from '../sounds';
import { isSilent } from '../standins';
import { C, F } from '../theme';
import { Head, Icon, IconTap, PlayPause, Shade, T, Tap, useDrag, useTick } from '../ui';

const LINE: Record<Key, string> = { fan: '#9fc0a4', rain: '#9fc3d6', train: '#9db1f0', cooler: '#8fbf9f', crickets: '#c9d977' };
const fill = StyleSheet.absoluteFill;

/* ---------- the regulator ---------- */

const NUMBERS = [[16, 89], [15, 36], [62, 9], [109, 36], [108, 89]] as const;
const DIAL = 78;
/** 25 pictures of the dial, ten degrees apart: turn it, or tap a number. */
function Knob() {
  const speed = usePlayer((s) => s.speed), still = useStill();
  const at = useSharedValue((speed - 1) * 6);
  useEffect(() => { const to = (speed - 1) * 6; at.value = still ? to : withTiming(to, { duration: 260, easing: EASE }); }, [at, speed, still]);
  const turn = useAnimatedStyle(() => ({ transform: [{ translateX: -Math.round(at.value) * DIAL }] }));
  const drag = useDrag({ move: (x, y) => setSpeed(speedAt((Math.atan2(x - 62, -(y - 62.6)) * 180) / Math.PI)) });
  return (
    <View
      {...drag} pointerEvents="box-only" accessible accessibilityRole="adjustable" accessibilityLabel="Fan speed" accessibilityValue={{ min: 1, max: 5, now: speed }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => setSpeed(Math.max(1, Math.min(5, speed + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      style={{ width: 124, height: 116, marginRight: -12, marginBottom: -6 }}
    >
      <View style={{ position: 'absolute', left: 25, top: 25.6, width: 74, height: 74, borderRadius: 37, overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', left: -2, top: -2 }, turn]}><Image source={artFile('knob')} fadeDuration={0} style={{ width: DIAL * 25, height: DIAL }} /></Animated.View>
      </View>
      {NUMBERS.map(([x, y], i) => <Text key={i} allowFontScaling={false} style={{ position: 'absolute', left: x - 12, top: y - 10, width: 24, textAlign: 'center', fontFamily: F.m, fontSize: 15, lineHeight: 20, color: i + 1 === speed ? '#fff3da' : C.dim }}>{i + 1}</Text>)}
    </View>
  );
}

/* ---------- the small coil ---------- */

const WHOLE = coilPath(1);
function MiniCoil({ to }: { to: number | null }) {
  const f = to == null ? 1 : Math.max(0.03, coilPart(to / 60)), end = COIL[Math.min(COIL_POINTS, Math.round(f * COIL_POINTS))]!;
  return (
    <Svg width={34} height={34} viewBox="-100 -100 200 200" fill="none">
      <G scale={0.84}>
        <Path d={WHOLE} stroke="#4f4a40" strokeWidth={9} />
        {to != null ? <><Path d={coilPath(f)} stroke="#8fa77f" strokeWidth={13} strokeLinecap="round" /><Circle cx={end[0]} cy={end[1]} r={18} fill="#f07a35" /></> : null}
      </G>
    </Svg>
  );
}

const side = { minWidth: 76, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 5 } as const;
const sideText = { fontSize: 14, lineHeight: 18, color: '#bdb6a7', fontVariant: ['tabular-nums' as const] };

/* ---------- the black screen ---------- */

function Dark({ ember }: { ember: boolean }) {
  const hint = useSharedValue(0);
  useEffect(() => { hint.value = withDelay(2000, withSequence(withTiming(1, { duration: 1200 }), withDelay(3000, withTiming(0, { duration: 1800 })))); }, [hint]);
  const shown = useAnimatedStyle(() => ({ opacity: hint.value }));
  return (
    <Animated.View entering={FadeIn.duration(2400).easing(Easing.linear)} exiting={FadeOut.duration(400)} style={[fill, { backgroundColor: C.black }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Screen is dark. Tap to bring it back." onPress={wake} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {ember ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#7a3413' }} /> : null}
        <Animated.View style={[{ position: 'absolute', bottom: 90 }, shown]}><T style={{ color: '#77716a' }}>Tap to bring it back</T></Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/* ---------- the screen ---------- */

const HIDE_AFTER = 7000;
/** Leave it alone and the controls go, then the light goes. */
function useQuiet(): readonly [quiet: boolean, touch: () => void] {
  const playing = usePlayer((s) => s.playing), asleep = usePlayer((s) => s.asleep), sheet = usePlayer((s) => s.sheet), dark = usePlayer((s) => s.settings.dark);
  const [quiet, setQuiet] = useState(false), [touches, setTouches] = useState(0), [reader, setReader] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setReader);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (asleep) return;
    setQuiet(false);
    // A screen reader gives no touches while it reads, so nothing may go away under it.
    if (!playing || sheet || reader) return;
    const a = setTimeout(() => setQuiet(true), HIDE_AFTER), b = setTimeout(sleep, dark * 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [touches, playing, asleep, sheet, dark, reader]);
  return [quiet, () => setTouches((n) => n + 1)];
}

export function Play() {
  const { width: w, height: h } = useWindowDimensions(), { top, bottom } = useSafeAreaInsets(), still = useStill();
  const on = usePlayer((s) => s.on), cur = usePlayer((s) => s.cur), playing = usePlayer((s) => s.playing), timer = usePlayer((s) => s.timer), hold = usePlayer((s) => s.hold);
  const asleep = usePlayer((s) => s.asleep), speed = usePlayer((s) => s.speed), take = usePlayer((s) => s.take), fadeMin = usePlayer((s) => s.settings.fade), afterCall = usePlayer((s) => s.settings.afterCall);
  const [quiet, touch] = useQuiet();
  useTick(1000, playing && timer != null && !asleep);
  const k = on[cur], to = timeLeft(), level = to == null || timer == null ? 1 : nightLevel(to, fadeSeconds(fadeMin, timer));

  // The rooms lie side by side. A finger moves them; letting go settles on one.
  const x = useSharedValue(-cur * w), [dragging, setDragging] = useState(false);
  const settle = (i: number) => { x.value = still ? -i * w : withTiming(-i * w, { duration: 500, easing: OUT }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => settle(cur), [cur, w, on.length]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const drag = (dx: number) => {
    if (Math.abs(dx) <= 8) return;
    if (!dragging) setDragging(true);
    const end = (cur === 0 && dx > 0) || (cur === on.length - 1 && dx < 0);
    x.value = -cur * w + dx * (end ? 0.25 : 1);
  };
  const drop = (dx: number, dy: number) => {
    setDragging(false);
    if (dy > 90 && dy > Math.abs(dx) * 1.5) return go('home');
    const next = Math.abs(dx) > 50 ? Math.max(0, Math.min(on.length - 1, cur - Math.sign(dx))) : cur;
    if (next === cur) settle(cur);
    else show(next);
  };
  const latest = useRef({ drag, drop });
  latest.current = { drag, drop };
  const swipe = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_e, g) => latest.current.drag(g.dx),
    onPanResponderRelease: (_e, g) => latest.current.drop(g.dx, g.dy),
    onPanResponderTerminate: () => latest.current.drop(0, 0),
  })).current.panHandlers;

  const night = useSharedValue(0), ui = useSharedValue(1), dim = (1 - level) * 0.9;
  useEffect(() => { night.value = withTiming(dim, { duration: 1200, easing: Easing.linear }); }, [night, dim]);
  useEffect(() => { ui.value = withTiming(quiet ? 0 : 1, { duration: quiet ? 1400 : 300, easing: EASE }); }, [ui, quiet]);
  const shade = useAnimatedStyle(() => ({ opacity: night.value })), controls = useAnimatedStyle(() => ({ opacity: ui.value }));

  const sub = !playing ? 'Paused'
    : level < 1 ? 'Going quiet'
    : k === 'fan' ? `Speed ${speed}`
    : on.length > 1 ? `with ${names(on.filter((_, i) => i !== cur)).toLowerCase()}`
    : to != null ? `Quiet by ${clock(new Date(Date.now() + to * 1000))}` : 'Until you stop it';
  const small = h < 700;
  return (
    <Animated.View entering={FadeIn.duration(still ? 200 : 420).easing(EASE)} exiting={FadeOut.duration(still ? 150 : 300)} onTouchStart={touch} style={[fill, { backgroundColor: C.black, overflow: 'hidden' }]} {...swipe}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: w * Math.max(1, on.length), flexDirection: 'row' }, slide]}>
        {on.map((s, i) => <View key={s} style={{ width: w, height: h, overflow: 'hidden' }}><Room k={s} w={w} h={h} moving={!asleep && (dragging || i === cur)} /></View>)}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[fill, { backgroundColor: C.black }, shade]} />

      {k ? (
        <Animated.View pointerEvents={quiet ? 'none' : 'box-none'} style={[fill, { justifyContent: 'space-between' }, controls]}>
          <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: top + 8, paddingBottom: 20 }}>
            <Shade id="top" stops={[[0, 0.53], [1, 0]]} />
            <IconTap name="down" label="Back to the house" onPress={() => go('home')} />
            <IconTap name="bookmark" label="Save this mix" onPress={() => openSheet('save')} />
          </View>
          <View pointerEvents="box-none" style={{ paddingHorizontal: 24, paddingTop: 50, paddingBottom: bottom + (small ? 14 : 24) }}>
            <Shade id="bottom" stops={[[0, 0], [0.34, 0.53], [0.66, 0.8], [1, 1]]} />
            {on.length > 1 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: -6, marginBottom: 6 }}>
                {on.map((s, i) => (
                  <Tap key={s} accessibilityState={{ selected: i === cur }} onPress={() => show(i)} style={{ minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' }}>
                    <T style={{ fontSize: 15, color: i === cur ? C.ink : C.dim }}>{NAMES[s].name}</T>
                    <View style={{ height: 2, borderRadius: 2, marginTop: 2, backgroundColor: i === cur ? LINE[s] : 'transparent' }} />
                  </Tap>
                ))}
              </View>
            ) : null}
            <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Head size={small ? 32 : 38}>{NAMES[k].name}</Head>
                <T style={{ color: C.dim, marginTop: 2, fontVariant: ['tabular-nums'] }}>{sub}</T>
                {isSilent(TAKES[k][take[k]] ?? TAKES[k][0]) ? <T style={{ color: C.gold, fontSize: 14, lineHeight: 19, marginTop: 2 }}>Test build: this one is a silent stand-in.</T> : null}
              </View>
              {k === 'fan' ? <Knob /> : null}
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel="Recording" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 14, marginHorizontal: -10, minHeight: 44 }}>
              {TAKES[k].length > 1 ? TAKES[k].map((t, i) => (
                <Tap key={t.name} accessibilityRole="radio" accessibilityState={{ checked: i === take[k] }} onPress={() => setTake(k, i)} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 22, justifyContent: 'center', backgroundColor: i === take[k] ? 'rgba(255,255,255,0.11)' : 'transparent' }}>
                  <T style={{ fontSize: 15, color: i === take[k] ? '#fbf3e2' : '#b5ae9f' }}>{t.name}</T>
                </Tap>
              )) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
              <Tap accessibilityLabel={to == null ? 'Timer' : `Timer, ${left(to)} left`} onPress={() => openSheet('timer')} style={side}><MiniCoil to={to} /><T style={sideText}>{to == null ? 'Timer' : left(to)}</T></Tap>
              <Tap accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={() => setPlaying(!playing)} style={{ width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bone }}><PlayPause playing={playing} size={28} color="#0a0a0a" /></Tap>
              <Tap onPress={() => openSheet('volumes')} style={side}><Icon name="volumes" size={34} color="#bdb6a7" width={1.3} /><T style={sideText}>Volumes</T></Tap>
            </View>
          </View>
        </Animated.View>
      ) : null}

      {hold ? (
        <Animated.View entering={still ? undefined : FadeInUp.duration(400).easing(OUT)} exiting={still ? undefined : FadeOut.duration(250)} accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 24, right: 24, top: top + 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: C.note }}>
          {/* The phone does not say whether it was a call, so the words fit both. */}
          <T style={{ flex: 1 }}>{hold === 'plug' ? 'Your headphones came out, so it stopped.' : afterCall ? 'Paused for a call or another app. After a call it comes back on its own.' : 'Paused for a call or another app.'}</T>
          <Tap onPress={() => setPlaying(true, 2)} style={{ minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' }}><T style={{ fontFamily: F.b, color: '#f3b083' }}>Play</T></Tap>
        </Animated.View>
      ) : null}
      {asleep ? <Dark ember={timer != null && playing} /> : null}
    </Animated.View>
  );
}
