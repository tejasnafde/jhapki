// Test builds can hold silent files in place of recordings that are not published yet (scripts/standins.js finds them).
// The app then says so. A release build with one fails before it gets here.
import Constants from 'expo-constants';
import { TAKES, type Take } from './sounds';

const silent = new Set(((Constants.expoConfig?.extra ?? {}) as { silent?: string[] }).silent);
export const isSilent = (t: Take): boolean => silent.has(t.id);

const all = Object.values(TAKES).flat();
export const SILENT_NOTE = silent.size ? `Test build: ${all.filter(isSilent).length} of ${all.length} recordings are silent stand-ins. You will hear: ${all.filter((t) => !isSilent(t)).map((t) => t.name.toLowerCase()).join(', ') || 'nothing'}.` : null;
