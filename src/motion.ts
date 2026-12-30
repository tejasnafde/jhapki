import { Easing } from 'react-native-reanimated';

/** Moves that start and end on the screen. */
export const EASE = Easing.bezier(0.2, 0, 0, 1);
/** Entrances: a fast start and a soft landing. */
export const OUT = Easing.bezier(0.05, 0.7, 0.1, 1);
