// One frame loop moves every picture. It runs only while a picture is on screen and something in it moves.
import { useEffect, useRef } from 'react';
import { makeMutable, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { usePlayer } from '../player';
import { FAN_SPEEDS, REST, motor, type Motor } from './turning';

/** Seconds of movement so far. It stands still while paused, so rain and fireflies freeze in place. */
export const seconds = makeMutable(3);
export const fan = makeMutable<Motor>({ a: REST, w: 0, stop: null });
/** The cooler's angle and speed. */
export const cooler = makeMutable({ a: 0, w: 0 });

/** The user's choice in Settings, or the phone's own reduced motion setting until they choose. */
export function useStill(): boolean {
  const phone = useReducedMotion(), own = usePlayer((s) => s.settings.still);
  return own ?? phone;
}

export function useFrameLoop(front: boolean): void {
  const still = useStill();
  const visible = usePlayer((s) => (s.view === 'home' || s.view === 'play') && !s.asleep) && front;
  const playing = usePlayer((s) => s.playing), speed = usePlayer((s) => s.speed);
  const hasFan = usePlayer((s) => s.on.includes('fan')), hasCooler = usePlayer((s) => s.on.includes('cooler'));
  const moving = playing && !still;
  const aim = useSharedValue({ moving: false, fan: 0, cooler: 0 });
  const want = useRef(false);

  const rest = () => { if (!want.current) loop.setActive(false); };
  const loop = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    const dt = Math.min(0.05, (timeSincePreviousFrame ?? 16) / 1000), to = aim.value;
    if (to.moving) seconds.value += dt;
    if (to.fan > 0 || fan.value.w > 0) fan.value = motor(fan.value, to.fan, dt);
    const c = cooler.value;
    if (to.cooler > 0 || c.w > 0.05) {
      const w = c.w + (to.cooler - c.w) * (1 - Math.exp(-dt / 1.2));
      cooler.value = { a: c.a + w * dt, w };
    }
    if (!to.moving && fan.value.w === 0 && c.w <= 0.05) scheduleOnRN(rest);
  }, false);

  useEffect(() => {
    aim.value = { moving, fan: moving && hasFan ? FAN_SPEEDS[speed - 1] ?? 4.4 : 0, cooler: moving && hasCooler ? 9 : 0 };
    want.current = moving;
    // Nothing on screen: stop at once, and carry on from the same picture later.
    if (!visible) loop.setActive(false);
    else if (!still) loop.setActive(true);
    if (still) {
      loop.setActive(false);
      fan.value = { a: REST, w: 0, stop: null };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, hasFan, hasCooler, speed, visible, still]);
}
