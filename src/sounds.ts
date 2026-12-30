// The one place that says which recording each sound plays. Sources and licences: README.md.
// len is the loop length in seconds. Every file has extra audio at both ends, so it loops from LOOP_FROM to LOOP_FROM + len.
import type { Key, Mix } from './logic';

export const LOOP_FROM = 0.25;

export interface Take {
  /** The file name in assets/sounds. */
  id: string;
  file: number;
  len: number;
  name: string;
  by: string;
  where: string;
  url: string;
  /** One playback rate for each fan speed. */
  rates?: readonly [number, number, number, number, number];
}
/** What the engine needs to play one loop. */
export interface Clip { file: number; len: number; rate: number }

export const TAKES: Record<Key, readonly [Take, ...Take[]]> = {
  fan: [
    { id: 'fan-wind', file: require('../assets/sounds/fan-wind.mp3'), len: 26.26, name: 'Ceiling fan', by: 'zach_ramirez', where: 'A ceiling fan', url: 'https://freesound.org/people/zach_ramirez/sounds/572941/', rates: [0.86, 0.93, 1, 1.07, 1.14] },
  ],
  rain: [
    { id: 'rain-kolkata', file: require('../assets/sounds/rain-kolkata.mp3'), len: 44.08, name: 'On a rooftop', by: 'Sukanta Majumdar', where: 'Under a tin shed in Kolkata', url: 'https://archive.org/details/aporee_55111_63012' },
    { id: 'rain-hallsgap', file: require('../assets/sounds/rain-hallsgap.mp3'), len: 44.12, name: 'In an old shed', by: 'Duane Null', where: 'Halls Gap, Australia', url: 'https://archive.org/details/aporee_66172_76498' },
    { id: 'rain-hyderabad', file: require('../assets/sounds/rain-hyderabad.mp3'), len: 43.54, name: 'Sudden shower', by: 'varunvenu88', where: 'Hyderabad', url: 'https://archive.org/details/aporee_69950_81453' },
  ],
  train: [
    { id: 'train-varanasi', file: require('../assets/sounds/train-varanasi.mp3'), len: 43.44, name: 'From Varanasi', by: 'gerrit.kalsbeek', where: 'Inside a train leaving Varanasi', url: 'https://archive.org/details/aporee_49003_55812' },
    { id: 'train-ukraine', file: require('../assets/sounds/train-ukraine.mp3'), len: 44.24, name: 'In the bunks', by: 'J\u00fcang Ren', where: 'A third-class sleeper, Ukraine', url: 'https://archive.org/details/aporee_27961_32224' },
    { id: 'train-katowice', file: require('../assets/sounds/train-katowice.mp3'), len: 44.64, name: 'Old rails', by: 'Piotrek Zyla', where: 'An old coach on jointed rails, Poland', url: 'https://archive.org/details/aporee_54431_62262' },
  ],
  cooler: [
    { id: 'cooler-tehran', file: require('../assets/sounds/cooler-tehran.mp3'), len: 42.88, name: 'Rooftop cooler', by: 'matebehbudi', where: 'A rooftop in Tehran', url: 'https://archive.org/details/aporee_53913_61634' },
  ],
  crickets: [
    { id: 'cr-bhului', file: require('../assets/sounds/cr-bhului.mp3'), len: 43.22, name: 'Village pond', by: 'prabuddhamukhopadhyay', where: 'Bhului, West Bengal, after monsoon rain', url: 'https://archive.org/details/aporee_64030_73837' },
    { id: 'cr-coxs', file: require('../assets/sounds/cr-coxs.mp3'), len: 44.22, name: 'By the sea', by: 'Sukanta Majumdar', where: 'A courtyard in Cox\u2019s Bazar', url: 'https://archive.org/details/aporee_55132_63019' },
  ],
};
export const TAKE_COUNT: Record<Key, number> = { fan: TAKES.fan.length, rain: TAKES.rain.length, train: TAKES.train.length, cooler: TAKES.cooler.length, crickets: TAKES.crickets.length };

export function clipOf(k: Key, take: number, speed: number): Clip {
  const t = TAKES[k][take] ?? TAKES[k][0];
  return { file: t.file, len: t.len, rate: t.rates?.[speed - 1] ?? 1 };
}

export const STARTERS: readonly Mix[] = [
  { name: 'Power is back', on: ['fan', 'crickets'], vol: { fan: 0.75, crickets: 0.4 }, take: {}, speed: 4 },
  { name: 'July', on: ['rain', 'fan'], vol: { rain: 0.8, fan: 0.45 }, take: {}, speed: 2 },
  { name: 'Sleeper class', on: ['train', 'rain'], vol: { train: 0.85, rain: 0.35 }, take: { train: 0 } },
  { name: 'Nani\u2019s in May', on: ['cooler', 'crickets'], vol: { cooler: 0.7, crickets: 0.35 }, take: { crickets: 0 } },
];
