// The timer is a mosquito coil: drag the glowing end, and it burns from there to the middle.
import { Canvas, Circle, Group, Image, Mask, Oval, Path, RadialGradient, rect, rrect, vec } from '@shopify/react-native-skia';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Easing, cancelAnimation, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { timeLeft } from '../engine';
import { COIL, COIL_MAX, COIL_POINTS, COIL_STEP, clock, coilAt, coilPart, coilPath, duration } from '../logic';
import { allNight, lightCoil, usePlayer } from '../player';
import { useArt, type Art } from '../scenes/art';
import { useStill } from '../scenes/clock';
import { C } from '../theme';
import { Go, Head, Pill, T, useDrag } from '../ui';

const W = 290, H = 264;
const ART: readonly Art[] = ['coil-1', 'coil-0'];
const PLATE = rrect(rect(-131, -131, 262, 262), 131, 131);

function Smoke({ d, width, clockwork, after }: { d: string; width: number; clockwork: SharedValue<number>; after: number }) {
  const opacity = useDerivedValue(() => { const q = (clockwork.value + after) % 1; return q < 0.3 ? (q / 0.3) * 0.35 : 0.35 * (1 - (q - 0.3) / 0.7); });
  const transform = useDerivedValue(() => { const q = (clockwork.value + after) % 1; return [{ translateX: 8 * q }, { translateY: 6 - 40 * q }, { scaleX: 0.6 + 0.9 * q }]; });
  return <Group opacity={opacity} transform={transform}><Path path={d} style="stroke" strokeWidth={width} strokeCap="round" color="#c9c3b6" /></Group>;
}

function Coil({ min, onChange }: { min: number; onChange: (min: number) => void }) {
  const images = useArt(ART), still = useStill(), f = coilPart(min), end = COIL[Math.round(f * COIL_POINTS)]!;
  const smoke = useSharedValue(0.3);
  useEffect(() => {
    if (still) return;
    smoke.value = 0;
    smoke.value = withRepeat(withTiming(1, { duration: 5000, easing: Easing.linear }), -1);
    return () => cancelAnimation(smoke);
  }, [smoke, still]);
  const drag = useDrag({ move: (x, y, first) => onChange(coilAt(x - W / 2, y - H / 2, first ? null : min)) });
  return (
    <View
      {...drag} pointerEvents="box-only" accessible accessibilityRole="adjustable" accessibilityLabel="Minutes until it goes quiet" accessibilityValue={{ text: duration(min) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => onChange(Math.max(COIL_STEP, Math.min(COIL_MAX, min + (e.nativeEvent.actionName === 'increment' ? COIL_STEP : -COIL_STEP))))}
      style={{ width: W, height: H, alignSelf: 'center' }}
    >
      {images ? (
        <Canvas style={{ width: W, height: H }}>
          <Group transform={[{ translateX: W / 2 }, { translateY: H / 2 }]}>
            <Group clip={PLATE}>
              <Image image={images[0]!} x={-W / 2} y={-H / 2} width={W} height={H} fit="fill" />
              <Mask mask={<Path path={coilPath(f)} style="stroke" strokeWidth={20} color="#fff" />}><Image image={images[1]!} x={-W / 2} y={-H / 2} width={W} height={H} fit="fill" /></Mask>
            </Group>
            <Group transform={[{ translateX: end[0] }, { translateY: end[1] }]}>
              <Circle cx={0} cy={0} r={46}><RadialGradient c={vec(0, 0)} r={46} colors={['rgba(255,154,74,0.85)', 'rgba(255,106,31,0.34)', 'rgba(255,90,16,0)']} positions={[0, 0.25, 1]} /></Circle>
              <Oval x={-7} y={-7.5} width={14} height={15} color="#ff7a2e" />
              <Oval x={-3.5} y={-4} width={7} height={8} color="#ffe0b8" />
              <Smoke d="M0 -8C-7 -20 8 -28 0 -42S-6 -60 2 -72" width={2} clockwork={smoke} after={0} />
              <Smoke d="M0 -8C7 -18 -6 -30 2 -40S8 -56 -2 -66" width={1.5} clockwork={smoke} after={0.5} />
            </Group>
          </Group>
        </Canvas>
      ) : null}
    </View>
  );
}

export function Timer() {
  const timer = usePlayer((s) => s.timer), fade = usePlayer((s) => s.settings.fade);
  const [min, setMin] = useState(() => { const to = timeLeft(); return to == null ? 45 : Math.max(COIL_STEP, Math.min(COIL_MAX, Math.ceil(to / 300) * 5)); });
  const last = Math.min(fade, min);
  return (
    <>
      <Coil min={min} onChange={setMin} />
      <Head size={34} style={{ textAlign: 'center', fontVariant: ['tabular-nums'], marginTop: 4 }}>{duration(min)}</Head>
      <T style={{ color: C.dim, textAlign: 'center', marginBottom: 14 }}>{`Quiet by ${clock(new Date(Date.now() + min * 60_000))}. The last ${last === 1 ? 'minute fades' : `${last} minutes fade`}.`}</T>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        {[30, 60, 120].map((m) => <Pill key={m} label={duration(m)} on={m === min} onPress={() => setMin(m)} style={{ paddingHorizontal: 11 }} />)}
        <Pill label="All night" onPress={allNight} style={{ paddingHorizontal: 11 }} />
      </View>
      <Go label={timer != null ? 'Change the timer' : 'Light it'} onPress={() => lightCoil(min)} />
    </>
  );
}
