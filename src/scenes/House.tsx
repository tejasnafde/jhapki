// The house cut open: one moonlit picture, with one layer of light for each lamp. Louder is brighter.
import { Canvas, Group, Image, LinearGradient, Mask, Paint, Picture, Rect, createPicture, vec, type SkImage } from '@shopify/react-native-skia';
import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cancelAnimation, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { KEYS, NAMES, lamp, type Key } from '../logic';
import { EASE } from '../motion';
import { toggle, usePlayer } from '../player';
import { F } from '../theme';
import { useArt, type Art } from './art';
import { fan, seconds, useStill } from './clock';
import { drawRoofRain, drawWhirl } from './fx';

/** Where to touch, and where the name goes, on the 390 x 520 picture. */
export const PLACE: Record<Key, { hit: readonly [number, number, number, number]; label: readonly [number, number]; at: readonly [number, number] }> = {
  fan: { hit: [80, 158, 184, 118], label: [172, 283], at: [150, 176] },
  rain: { hit: [28, 92, 284, 66], label: [168, 84], at: [170, 130] },
  train: { hit: [0, 372, 390, 110], label: [195, 494], at: [195, 415] },
  cooler: { hit: [6, 186, 66, 80], label: [38, 284], at: [40, 226] },
  crickets: { hit: [272, 214, 116, 156], label: [336, 208], at: [330, 290] },
};
const ALL: readonly Art[] = ['house-moon', 'house-fan', 'house-rain', 'house-train', 'house-cooler', 'house-crickets', 'house-coil', 'whirl'];
const LAYERS: readonly (readonly [Key, number])[] = [['rain', 2], ['train', 3], ['cooler', 4], ['crickets', 5]];

function useLight(to: number, still: boolean): SharedValue<number> {
  const v = useSharedValue(to);
  useEffect(() => { v.value = still ? to : withTiming(to, { duration: 900, easing: EASE }); }, [v, to, still]);
  return v;
}

function Lamp({ image, light, w }: { image: SkImage; light: SharedValue<number>; w: number }) {
  return <Image image={image} x={0} y={0} width={w} height={(w * 4) / 3} fit="fill" blendMode="screen" opacity={light} />;
}
/** The picture melts into the black of the screen at the bottom, and at the sides where there is room beside it. */
function Edges({ w, sides, children }: { w: number; sides: boolean; children: React.ReactNode }) {
  const h = (w * 4) / 3;
  return (
    <Mask mask={(
      <Group>
        <Rect x={0} y={0} width={w} height={h}><LinearGradient start={vec(0, 0)} end={vec(0, h)} colors={['#000', '#000', '#0000']} positions={[0, 0.86, 0.99]} /></Rect>
        {sides ? <Rect x={0} y={0} width={w} height={h} blendMode="dstIn"><LinearGradient start={vec(0, 0)} end={vec(w, 0)} colors={['#0000', '#000', '#000', '#0000']} positions={[0, 0.1, 0.9, 1]} /></Rect> : null}
      </Group>
    )}>
      {children}
    </Mask>
  );
}

/** The live house. `moving` is false when it is not on screen, so nothing is drawn for nobody. */
export function House({ w, sides, moving }: { w: number; sides: boolean; moving: boolean }) {
  const images = useArt(ALL), still = useStill();
  const on = usePlayer((s) => s.on), vol = usePlayer((s) => s.vol), playing = usePlayer((s) => s.playing), timer = usePlayer((s) => s.timer), first = usePlayer((s) => s.settings.firstRun);
  const level = (k: Key) => (on.includes(k) ? (playing ? 1 : 0.45) * lamp(vol[k]) : 0);
  const lights: Record<Key, SharedValue<number>> = {
    fan: useLight(first ? 0.28 : level('fan'), still), rain: useLight(level('rain'), still), train: useLight(level('train'), still),
    cooler: useLight(level('cooler'), still), crickets: useLight(level('crickets'), still),
  };
  const coil = useLight(timer != null ? 1 : 0, still);

  // On first run the fan's lamp breathes, to show where to tap.
  const breath = useSharedValue(0);
  useEffect(() => {
    if (!first || still || !moving) return;
    breath.value = withRepeat(withTiming(1, { duration: 1800, easing: EASE }), -1, true);
    return () => { cancelAnimation(breath); breath.value = 0; };
  }, [first, still, moving, breath]);
  const fanLight = useDerivedValue(() => lights.fan.value + breath.value * 0.42);

  const strip = images?.[7] ?? null;
  const whirl = useDerivedValue(() => createPicture((c) => { 'worklet'; if (strip) drawWhirl(c, strip, fan.value.a); }), [strip]);
  const raining = moving && on.includes('rain');
  const roof = useDerivedValue(() => createPicture((c) => { 'worklet'; if (raining) drawRoofRain(c, seconds.value); }), [raining]);

  const h = (w * 4) / 3, toPicture = useMemo(() => [{ scale: w / 780 }], [w]);
  return (
    <View style={{ width: w, height: h }}>
      {images ? (
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Edges w={w} sides={sides}>
            <Image image={images[0]!} x={0} y={0} width={w} height={h} fit="fill" />
            {LAYERS.map(([k, i]) => <Lamp key={k} image={images[i]!} light={lights[k]} w={w} />)}
            <Lamp image={images[6]!} light={coil} w={w} />
            <Group layer={<Paint blendMode="screen" opacity={fanLight} />}>
              <Image image={images[1]!} x={0} y={0} width={w} height={h} fit="fill" />
              <Group transform={toPicture}><Picture picture={whirl} /></Group>
            </Group>
            <Group layer={<Paint blendMode="screen" opacity={lights.rain} />}>
              <Group transform={toPicture}><Picture picture={roof} /></Group>
            </Group>
          </Edges>
        </Canvas>
      ) : null}
      {KEYS.map((k) => {
        const { hit: [x, y, hw, hh], label: [lx, ly] } = PLACE[k], z = w / 390, lit = on.includes(k);
        return (
          <React.Fragment key={k}>
            <Pressable accessibilityRole="switch" accessibilityLabel={NAMES[k].name} accessibilityState={{ checked: lit }} onPress={() => toggle(k)} style={{ position: 'absolute', left: x * z, top: y * z, width: hw * z, height: hh * z }} />
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', left: lx * z - 80, top: ly * z - 12, width: 160, alignItems: 'center' }}>
              <Text allowFontScaling={false} style={{ fontFamily: F.m, fontSize: Math.max(12.5, Math.min(16, 14 * z)), lineHeight: 24, color: lit || (first && k === 'fan') ? '#f6eedd' : '#a39d90', textShadowColor: '#000', textShadowRadius: 6 }}>
                {k === 'cooler' ? 'Cooler' : NAMES[k].name}
              </Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

const LIT: Record<Key, Art> = { fan: 'house-fan', rain: 'house-rain', train: 'house-train', cooler: 'house-cooler', crickets: 'house-crickets' };
/** A small still house with some lamps lit, for a saved mix. */
export function HouseStill({ on, w }: { on: readonly Key[]; w: number }) {
  const names = useMemo<readonly Art[]>(() => ['house-moon', ...on.map((k) => LIT[k])], [on]);
  const images = useArt(names), h = (w * 4) / 3;
  if (!images) return null;
  return (
    <Canvas style={{ width: w, height: h }} pointerEvents="none">
      <Edges w={w} sides={false}>
        <Image image={images[0]!} x={0} y={0} width={w} height={h} fit="fill" />
        {images.slice(1).map((im, i) => <Image key={i} image={im} x={0} y={0} width={w} height={h} fit="fill" blendMode="screen" opacity={0.9} />)}
      </Edges>
    </Canvas>
  );
}
