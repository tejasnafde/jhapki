// Shared pieces: the look of the approved prototype in React Native.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeInRight, FadeOut, SlideOutDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { EASE, OUT } from './motion';
import { closeSheet, go, usePlayer, type View as Place } from './player';
import { useStill } from './scenes/clock';
import { C, F } from './theme';

const ICONS = {
  back: 'M15 6l-6 6 6 6', down: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6', next: 'M9 6l6 6-6 6', x: 'M7 7l10 10M17 7L7 17',
  bookmark: 'M6 4h12v16l-6-4.5L6 20z',
  settings: 'M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20M13.5 7a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M5.5 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  volumes: 'M5 5v14M12 5v14M19 5v14',
} as const;
export type IconName = keyof typeof ICONS;
export function Icon({ name, size = 24, color = C.ink, width = 1.7 }: { name: IconName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={ICONS[name]} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      {name === 'volumes' ? <Path d="M3 14h4M10 8h4M17 12h4" stroke={color} strokeWidth={3} strokeLinecap="round" /> : null}
    </Svg>
  );
}
export function PlayPause({ playing, size, color }: { playing: boolean; size: number; color: string }) {
  const still = useStill();
  return (
    <Animated.View key={String(playing)} entering={still ? undefined : FadeIn.duration(200)} style={{ marginLeft: playing ? 0 : 2 }}>
      <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M6 3.5v17l14-8.5z'} fill={color} /></Svg>
    </Animated.View>
  );
}

/** Anything to tap. It gives a little under the finger. */
export function Tap({ style, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return <Pressable accessibilityRole="button" {...rest} style={({ pressed }) => [style, pressed && { transform: [{ scale: 0.96 }] }]}>{children}</Pressable>;
}
export function IconTap({ name, label, onPress, color, style }: { name: IconName; label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  return <Tap accessibilityLabel={label} onPress={onPress} style={[{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, style]}><Icon name={name} color={color} /></Tap>;
}

/** Android stops the letters at the largest size we allow, but keeps on growing the line height. This takes that part off. */
function useLine(most: number): number {
  const { fontScale } = useWindowDimensions();
  return Platform.OS === 'android' ? Math.min(1, most / fontScale) : 1;
}
export function T({ style, ...rest }: React.ComponentProps<typeof Text>) {
  const own = StyleSheet.flatten(style), line = useLine(1.4) * (own?.lineHeight ?? 22);
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[{ fontFamily: F.r, fontSize: 16, color: C.ink }, own, { lineHeight: line }]} />;
}
export function Head({ size = 27, style, children }: { size?: number; style?: StyleProp<TextStyle>; children: React.ReactNode }) {
  const line = useLine(1.3) * Math.round(size * 1.35);
  return <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[{ fontFamily: F.head, fontSize: size, lineHeight: line, color: C.ink }, style]}>{children}</Text>;
}

export function Pill({ label, on = false, onPress, role = 'button', style }: { label: string; on?: boolean; onPress: () => void; role?: 'button' | 'radio'; style?: StyleProp<ViewStyle> }) {
  return (
    <Tap accessibilityRole={role} accessibilityState={role === 'radio' ? { checked: on } : { selected: on }} onPress={onPress} style={[{ minHeight: 48, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.bone : C.chip }, style]}>
      <T numberOfLines={1} style={on ? { color: C.onBone } : null}>{label}</T>
    </Tap>
  );
}
export function Go({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Tap disabled={disabled} accessibilityState={{ disabled: !!disabled }} onPress={onPress} style={{ minHeight: 56, borderRadius: 28, marginTop: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ember, opacity: disabled ? 0.5 : 1 }}>
      <T style={{ fontFamily: F.b, fontSize: 17, color: C.onEmber }}>{label}</T>
    </Tap>
  );
}

/** Draws again every `ms`, for text that counts down. */
export function useTick(ms: number, on: boolean): void {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms, on]);
}

/** A finger on one thing. `move` gets the place on it, from its left and top edge. */
export function useDrag(h: { start?: () => void; move: (x: number, y: number, first: boolean) => void; end?: () => void }) {
  const cb = useRef(h);
  cb.current = h;
  const from = useRef({ x: 0, y: 0 });
  return useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const { locationX: x, locationY: y } = e.nativeEvent;
      from.current = { x, y };
      cb.current.start?.();
      cb.current.move(x, y, true);
    },
    onPanResponderMove: (_e, g) => cb.current.move(from.current.x + g.dx, from.current.y + g.dy, false),
    onPanResponderRelease: () => cb.current.end?.(),
    onPanResponderTerminate: () => cb.current.end?.(),
  })).current.panHandlers;
}

/* ---------- pages ---------- */

export function Page({ to, title, children }: { to: Place; title: string; children: React.ReactNode }) {
  const { top, bottom } = useSafeAreaInsets(), still = useStill();
  return (
    <Animated.View entering={still ? undefined : FadeInRight.duration(420).easing(OUT)} exiting={still ? undefined : FadeOut.duration(200)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.black, paddingTop: top + 8, paddingBottom: bottom }}>
      <IconTap name="back" label="Back" onPress={() => go(to)} style={{ marginLeft: 10 }} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 40 }}>
        <Head size={30} style={{ marginBottom: 6 }}>{title}</Head>
        {children}
      </ScrollView>
    </Animated.View>
  );
}

/* ---------- sheets ---------- */

/** Slides up from the bottom. A tap beside it, a pull down or the back button closes it. */
export function Sheet({ children }: { children: React.ReactNode }) {
  const { height } = useWindowDimensions(), { bottom } = useSafeAreaInsets(), still = useStill();
  const y = useSharedValue(still ? 0 : height);
  useEffect(() => { y.value = still ? 0 : withTiming(0, { duration: 500, easing: OUT }); }, [y, still]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const pull = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_e, g) => { y.value = Math.max(0, g.dy); },
    onPanResponderRelease: (_e, g) => {
      if (g.dy <= 80) y.value = withTiming(0, { duration: 300, easing: OUT });
      else y.value = withTiming(700, { duration: 220, easing: EASE }, () => { scheduleOnRN(closeSheet); });
    },
  })).current.panHandlers;
  return (
    <KeyboardAvoidingView behavior="padding" accessibilityViewIsModal style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end' }}>
      <Animated.View entering={still ? undefined : FadeIn.duration(300)} exiting={still ? undefined : FadeOut.duration(300)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.scrim }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={closeSheet} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View exiting={still ? undefined : SlideOutDown.duration(320)} style={[{ maxHeight: '92%', backgroundColor: C.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingBottom: bottom + 24 }, slide]}>
        <View {...pull} style={{ height: 32, marginHorizontal: -22, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#4a433a' }} />
        </View>
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

export function Toast() {
  const toast = usePlayer((s) => s.toast), still = useStill();
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!toast) return;
    setShown(toast.id);
    const id = setTimeout(() => setShown(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);
  if (!toast || shown !== toast.id) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: 186, alignItems: 'center' }}>
      <Animated.View key={toast.id} accessibilityLiveRegion="polite" entering={still ? undefined : FadeIn.duration(250)} exiting={still ? undefined : FadeOut.duration(250)} style={{ backgroundColor: C.bone, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 18 }}>
        <T style={{ color: C.onBone, textAlign: 'center' }}>{toast.text}</T>
      </Animated.View>
    </View>
  );
}

/** A soft dark edge behind text that lies on a picture. Stops are [place, opacity of black], from the top. */
export function Shade({ id, stops }: { id: string; stops: readonly (readonly [number, number])[] }) {
  return (
    // The view reaches over its parent's padding; an Svg with a size in percent does not.
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">{stops.map(([at, o]) => <Stop key={at} offset={at} stopColor="#000" stopOpacity={o} />)}</LinearGradient></Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
