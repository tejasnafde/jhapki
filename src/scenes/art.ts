// Loads the pictures once and keeps them decoded, ready for Skia to draw every frame.
import { Skia, loadData, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { recordError } from '../telemetry';

const FILES = {
  'house-moon': require('../../assets/art/house-moon.webp'), 'house-fan': require('../../assets/art/house-fan.webp'),
  'house-rain': require('../../assets/art/house-rain.webp'), 'house-train': require('../../assets/art/house-train.webp'),
  'house-cooler': require('../../assets/art/house-cooler.webp'), 'house-crickets': require('../../assets/art/house-crickets.webp'),
  'house-coil': require('../../assets/art/house-coil.webp'), whirl: require('../../assets/art/whirl.webp'),
  blades: require('../../assets/art/blades.webp'), sweep: require('../../assets/art/sweep.webp'),
  knob: require('../../assets/art/knob.webp'),
  'coil-0': require('../../assets/art/coil-0.webp'), 'coil-1': require('../../assets/art/coil-1.webp'),
  'room-fan': require('../../assets/art/room-fan.webp'), 'room-rain': require('../../assets/art/room-rain.webp'),
  'room-train': require('../../assets/art/room-train.webp'), 'room-cooler': require('../../assets/art/room-cooler.webp'),
  'room-crickets': require('../../assets/art/room-crickets.webp'),
  'spin-0': require('../../assets/art/spin-0.webp'), 'spin-1': require('../../assets/art/spin-1.webp'), 'spin-2': require('../../assets/art/spin-2.webp'),
  'spin-3': require('../../assets/art/spin-3.webp'), 'spin-4': require('../../assets/art/spin-4.webp'), 'spin-5': require('../../assets/art/spin-5.webp'),
  'spin-6': require('../../assets/art/spin-6.webp'), 'spin-7': require('../../assets/art/spin-7.webp'), 'spin-8': require('../../assets/art/spin-8.webp'),
  'spin-9': require('../../assets/art/spin-9.webp'), 'spin-10': require('../../assets/art/spin-10.webp'), 'spin-11': require('../../assets/art/spin-11.webp'),
  'spin-12': require('../../assets/art/spin-12.webp'), 'spin-13': require('../../assets/art/spin-13.webp'), 'spin-14': require('../../assets/art/spin-14.webp'),
  'spin-15': require('../../assets/art/spin-15.webp'), 'spin-16': require('../../assets/art/spin-16.webp'), 'spin-17': require('../../assets/art/spin-17.webp'),
  'spin-18': require('../../assets/art/spin-18.webp'), 'spin-19': require('../../assets/art/spin-19.webp'), 'spin-20': require('../../assets/art/spin-20.webp'),
  'spin-21': require('../../assets/art/spin-21.webp'), 'spin-22': require('../../assets/art/spin-22.webp'), 'spin-23': require('../../assets/art/spin-23.webp'),
} as const satisfies Record<string, number>;
export type Art = keyof typeof FILES;
export const artFile = (name: Art): number => FILES[name];

const ready = new Map<Art, Promise<SkImage | null>>();
let queue: Promise<unknown> = Promise.resolve();

function load(name: Art): Promise<SkImage | null> {
  let p = ready.get(name);
  if (!p) {
    // One at a time, so that decoding does not hold up touches.
    p = queue.then(async () => {
      const image = await loadData(FILES[name], Skia.Image.MakeImageFromEncoded.bind(Skia.Image));
      // Decodes it now. Otherwise Skia may decode the file again while it draws.
      return image?.makeNonTextureImage() ?? image;
    }).catch((err: unknown) => {
      recordError(err);
      ready.delete(name);
      return null;
    });
    ready.set(name, p);
    queue = p;
  }
  return p;
}

/** The pictures in the order asked for; null until all of them are there. `names` must be a constant or memoized. */
export function useArt(names: readonly Art[]): SkImage[] | null {
  const [got, setGot] = useState<{ names: readonly Art[]; images: SkImage[] } | null>(null);
  useEffect(() => {
    let on = true;
    void Promise.all(names.map(load)).then((all) => {
      const images = all.filter((i): i is SkImage => i !== null);
      if (on && images.length === names.length) setGot({ names, images });
    });
    return () => { on = false; };
  }, [names]);
  return got?.names === names ? got.images : null;
}

/** Pictures of a third of a turn of the big fan. */
export const SPIN: readonly Art[] = Array.from({ length: 24 }, (_, i) => `spin-${i}` as Art);
