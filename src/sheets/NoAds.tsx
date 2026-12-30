import React, { useState } from 'react';
import { View } from 'react-native';
import { closeSheet, say, usePlayer } from '../player';
import { buyNoAds, loadStore } from '../purchases';
import { RoomSlice } from '../scenes/Room';
import { restore } from '../screens/Settings';
import { C } from '../theme';
import { Go, Head, T, Tap } from '../ui';

export function NoAds() {
  const price = usePlayer((s) => s.price), [busy, setBusy] = useState(false), [w, setW] = useState(0);
  const wait = async (job: () => Promise<unknown>) => {
    setBusy(true);
    await job().finally(() => setBusy(false));
  };
  const buy = async () => {
    const got = await buyNoAds();
    if (got === 'yes') { closeSheet(); say('Paid. The ads are gone. Thank you.'); }
    if (got === 'pending') { closeSheet(); say('The store is waiting for your payment. The ads go once it arrives.'); }
    if (got === 'failed') say('The payment did not go through.');
  };
  if (!price) {
    return (
      <>
        <Head size={26}>The store is not answering</Head>
        <T style={{ color: C.dim, marginTop: 2 }}>Check your connection and try again. Nothing was charged.</T>
        <Go label="Try again" disabled={busy} onPress={() => { void wait(async () => { if (!(await loadStore())) say('Still no answer. Try again later.'); }); }} />
      </>
    );
  }
  return (
    <>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 150, marginBottom: 18 }}>{w ? <RoomSlice k="crickets" w={w} style={{ height: 150, borderRadius: 18 }} /> : null}</View>
      <Head size={26}>Remove the ads</Head>
      <T style={{ color: C.dim, marginTop: 2 }}>Pay once and the banner on the house screen goes for good. All the sounds are free either way.</T>
      <Go label={`${price}, once`} disabled={busy} onPress={() => { void wait(buy); }} />
      <Tap disabled={busy} onPress={() => { void wait(async () => { if (await restore()) closeSheet(); }); }} style={{ minHeight: 48, marginTop: 6, alignItems: 'center', justifyContent: 'center' }}><T style={{ color: C.dim }}>Restore a purchase</T></Tap>
    </>
  );
}
