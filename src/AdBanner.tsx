// The banner on the house screen. When it must not show, the whole ad view is removed, so nothing can load or refresh:
// with a timer running, on any other screen, in the background or locked, and after paying (adShown in logic.ts).
import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { BANNER_UNIT, adsModule } from './ads';
import { track } from './events';
import { adShown } from './logic';
import { usePlayer } from './player';

export function AdBanner() {
  const view = usePlayer((s) => s.view), timer = usePlayer((s) => s.timer), ready = usePlayer((s) => s.adsReady), noAds = usePlayer((s) => s.settings.noAds);
  const [background, setBackground] = useState(AppState.currentState === 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setBackground(s === 'background'));
    return () => sub.remove();
  }, []);
  const ads = adsModule();
  if (noAds) return <View style={{ height: 16 }} />;
  return (
    // The space stays when the ad goes, so the house does not jump.
    <View style={{ height: 82, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 }}>
      {ads && adShown({ view, hasTimer: timer != null, noAds, ready, background }) ? (
        <ads.BannerAd
          unitId={BANNER_UNIT}
          size={ads.BannerAdSize.BANNER}
          // Chosen by the app's content and general area, not by the person, as the privacy policy says.
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          onAdImpression={() => track('ad_shown', { placement: 'house' })}
          onAdFailedToLoad={() => track('ad_failed', { placement: 'house', at: 'load' })}
          onAdClosed={() => track('ad_closed', { placement: 'house' })}
        />
      ) : null}
    </View>
  );
}
