// The one ad: a banner on the house screen (react-native-google-mobile-ads). AdBanner.tsx shows it.
// Nothing is requested before Google's consent form allows it.
import { Platform } from 'react-native';
import { TEST_TOOLS, setTelemetryConsent } from './telemetry';
import { usePlayer } from './player';

// Development builds, and test builds made with APP_TEST_TOOLS=1, use Google's test units, so nobody taps a real ad while
// testing. Only store builds use the real ones. Never tap a real ad.
const ios = Platform.OS === 'ios';
export const BANNER_UNIT = __DEV__ || TEST_TOOLS
  ? (ios ? 'ca-app-pub-3940256099942544/2934735716' : 'ca-app-pub-3940256099942544/6300978111')
  : (ios ? 'ca-app-pub-8366452176995091/8887100021' : 'ca-app-pub-8366452176995091/1391753382');

export type AdsModule = typeof import('react-native-google-mobile-ads');
let mod: AdsModule | null = null;
let started = false;
export const adsModule = (): AdsModule | null => mod;

/** Asks for consent where the law needs it, then starts the SDK. Once per app start. */
export async function initAds(): Promise<void> {
  if (started || Platform.OS === 'web') return;
  started = true;
  try {
    // Lazy, so a build without the native module still runs.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('react-native-google-mobile-ads') as AdsModule;
    // Offline, or no form to show: the answer stored earlier still decides below.
    await mod.AdsConsent.gatherConsent().catch(() => {});
    const info = await mod.AdsConsent.getConsentInfo();
    await reportConsent(info.status);
    // Someone who paid is never asked to load an ad, but the consent answer above still decides telemetry.
    if (!info.canRequestAds || usePlayer.getState().settings.noAds) return;
    await mod.default().setRequestConfiguration({ maxAdContentRating: mod.MaxAdContentRating.PG });
    await mod.default().initialize();
    usePlayer.setState({ adsReady: true });
  } catch {
    mod = null; // no ads this session; the sounds work the same
  }
}

/** Tells telemetry whether it may run: always where no form applies, else only if the user allowed storage on the device. */
async function reportConsent(status: string): Promise<void> {
  if (!mod) return;
  if (status === mod.AdsConsentStatus.NOT_REQUIRED) return setTelemetryConsent(true);
  // Unknown (for example offline on the first start): leave telemetry as it was.
  if (status !== mod.AdsConsentStatus.OBTAINED) return;
  const choices = await mod.AdsConsent.getUserChoices().catch(() => null);
  if (choices) setTelemetryConsent(choices.storeAndAccessInformationOnDevice === true);
}

/** True where Google's consent form applies (for example the EEA and the UK): Settings must then offer a way back to it. */
export async function adChoicesNeeded(): Promise<boolean> {
  if (!mod) return false;
  const info = await mod.AdsConsent.getConsentInfo().catch(() => null);
  return info?.privacyOptionsRequirementStatus === mod.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
}

/** Opens Google's form so the user can change the consent answer. */
export function showAdChoices(): void {
  const m = mod;
  if (!m) return;
  void m.AdsConsent.showPrivacyOptionsForm()
    .then(() => m.AdsConsent.getConsentInfo())
    .then((info) => {
      if (!info.canRequestAds) usePlayer.setState({ adsReady: false });
      return reportConsent(info.status);
    })
    .catch(() => {});
}
