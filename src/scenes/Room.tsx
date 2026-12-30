// One full-screen room for each sound. The picture always covers the phone and is lined up from the top.
import { Canvas, Group, Image, Picture, createPicture } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { Image as Photo, View, type StyleProp, type ViewStyle } from 'react-native';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { lamp, type Key } from '../logic';
import { EASE } from '../motion';
import { usePlayer } from '../player';
import { SPIN, artFile, useArt, type Art } from './art';
import { cooler, fan, seconds, useStill } from './clock';
import { drawCooler, drawFan, drawFireflies, drawRain, drawTrain, sway } from './fx';
import { restShare } from './turning';

const PIC: Record<Key, readonly Art[]> = { fan: ['room-fan'], rain: ['room-rain'], train: ['room-train', 'sweep'], cooler: ['room-cooler', 'blades'], crickets: ['room-crickets'] };
const NONE: readonly Art[] = [];

export function Room({ k, w, h, moving }: { k: Key; w: number; h: number; moving: boolean }) {
  const images = useArt(PIC[k]), spin = useArt(k === 'fan' ? SPIN : NONE), still = useStill();
  const playing = usePlayer((s) => s.playing), vol = usePlayer((s) => s.vol[k]);
  const picW = Math.max(w, (390 / 844) * h), z = picW / 390, left = (w - picW) / 2;

  const to = (playing ? 1 : 0.4) * lamp(vol), light = useSharedValue(to);
  useEffect(() => { light.value = still ? to : withTiming(to, { duration: 500, easing: EASE }); }, [light, to, still]);

  const extra = images?.[1] ?? null;
  const picture = useDerivedValue(() => createPicture((c) => {
    'worklet';
    if (!moving) return;
    if (k === 'fan') { if (spin && spin.length) drawFan(c, spin, fan.value.a, fan.value.w); }
    else if (k === 'rain') drawRain(c, seconds.value);
    else if (k === 'train') { if (extra) drawTrain(c, extra, seconds.value); }
    else if (k === 'cooler') { if (extra) drawCooler(c, extra, cooler.value.a, seconds.value); }
    else drawFireflies(c, seconds.value);
  }), [k, moving, spin, extra]);
  // The sharp still picture lies on top, and is only seen while the fan stands or settles.
  const spinning = !!spin?.length && moving && k === 'fan';
  const sharp = useDerivedValue(() => (spinning ? restShare(fan.value) : 1), [spinning]);
  const place = useDerivedValue(() => {
    const s = k === 'train' && !still ? sway(seconds.value) : { x: 0, y: 0 }, grow = k === 'train' && !still ? 1.012 : 1;
    return [{ translateX: left - (picW * (grow - 1)) / 2 + s.x }, { translateY: (-844 * z * (grow - 1)) / 2 + s.y }, { scale: z * grow }];
  }, [k, still, left, picW, z]);

  if (!images) return null;
  const base = <Image image={images[0]!} x={0} y={0} width={390} height={844} fit="fill" />;
  return (
    <Canvas style={{ width: w, height: h }} pointerEvents="none">
      <Group transform={place} opacity={light}>
        {k === 'fan' ? <><Picture picture={picture} /><Group opacity={sharp}>{base}</Group></> : <>{base}<Picture picture={picture} /></>}
      </Group>
    </Canvas>
  );
}

/** Which slice of the 390 x 844 room is worth showing in a small strip. */
const SLICE: Record<Key, number> = { fan: 285, rain: 215, train: 390, cooler: 320, crickets: 405 };
/** A still slice of a room. */
export function RoomSlice({ k, w, x = 0, style }: { k: Key; w: number; x?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ overflow: 'hidden' }, style]}>
      <Photo source={artFile(`room-${k}`)} fadeDuration={0} style={{ position: 'absolute', left: x, top: Math.round((-SLICE[k] / 390) * w), width: w, height: (w * 844) / 390 }} />
    </View>
  );
}
