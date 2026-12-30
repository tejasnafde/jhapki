import * as StoreReview from 'expo-store-review';
import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { adChoicesNeeded, showAdChoices } from '../ads';
import { BRAND } from '../brand';
import { track } from '../events';
import { OUT } from '../motion';
import { go, openSheet, saveSettings, say, setAlongside, setFade, usePlayer } from '../player';
import { restoreNoAds } from '../purchases';
import { openMail, type MailKind } from '../report';
import { useStill } from '../scenes/clock';
import { TEST_TOOLS, testCrash } from '../telemetry';
import { C, F } from '../theme';
import { Icon, Page, Pill, T, Tap } from '../ui';

const row = { paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: C.line } as const;
const Title = ({ children }: { children: string }) => <T accessibilityRole="header" style={{ fontFamily: F.m, color: C.dim, marginTop: 30 }}>{children}</T>;
const Words = ({ name, line }: { name: string; line?: string }) => (
  <View style={{ flex: 1 }}>
    <T style={{ fontFamily: F.m }}>{name}</T>
    {line ? <T style={{ color: C.dim, fontSize: 15, lineHeight: 21 }}>{line}</T> : null}
  </View>
);

function Choice({ name, line, options, value, onPick }: { name: string; line: string; options: readonly (readonly [number, string])[]; value: number; onPick: (v: number) => void }) {
  return (
    <View style={row}>
      <Words name={name} line={line} />
      <View accessibilityRole="radiogroup" accessibilityLabel={name} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {options.map(([v, t]) => <Pill key={v} role="radio" label={t} on={v === value} onPress={() => onPick(v)} style={{ paddingHorizontal: 15 }} />)}
      </View>
    </View>
  );
}
function Switch({ name, line, on, onChange }: { name: string; line: string; on: boolean; onChange: (on: boolean) => void }) {
  const still = useStill(), v = useSharedValue(on ? 20 : 0);
  useEffect(() => { v.value = still ? (on ? 20 : 0) : withTiming(on ? 20 : 0, { duration: 300, easing: OUT }); }, [v, on, still]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: v.value }] }));
  return (
    <Tap accessibilityRole="switch" accessibilityLabel={`${name}. ${line}`} accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={[row, { flexDirection: 'row', alignItems: 'center', gap: 16 }]}>
      <Words name={name} line={line} />
      <View style={{ width: 52, height: 32, borderRadius: 16, backgroundColor: on ? '#8a4a28' : '#332d26' }}>
        <Animated.View style={[{ position: 'absolute', left: 4, top: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: on ? '#ffe3cc' : '#8f897c' }, slide]} />
      </View>
    </Tap>
  );
}
function Row({ name, line, end, onPress }: { name: string; line?: string; end?: string | null; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={[row, { flexDirection: 'row', alignItems: 'center', gap: 16 }]}>
      <Words name={name} line={line} />
      {end ? <T style={{ fontFamily: F.b, fontSize: 18, color: '#ffd9a6' }}>{end}</T> : <Icon name="next" color={C.dim} />}
    </Tap>
  );
}

/** Restore purchases, from here and from the sheet. */
export async function restore(): Promise<boolean> {
  const got = await restoreNoAds();
  say(got === 'yes' ? 'Restored. The ads are gone.' : got === 'nothing' ? 'No purchase found on this store account.' : 'The store is not answering. Try again later.');
  return got === 'yes';
}
const open = (url: string) => { Linking.openURL(url).catch(() => say('No browser opened.')); };

export function Settings() {
  const s = usePlayer((st) => st.settings), price = usePlayer((st) => st.price), still = useStill();
  const [choices, setChoices] = useState(false);
  useEffect(() => { void adChoicesNeeded().then(setChoices); }, []);
  const mail = (kind: MailKind) => { void openMail(kind).then((ok) => { if (!ok) openSheet('mail'); }); };
  // Null on an iPhone until the app has its App Store page (ios.appStoreUrl in app.json).
  const store = StoreReview.storeUrl();
  return (
    <Page to="home" title="Settings">
      <Title>At night</Title>
      <Choice name="Fade at the end of the timer" line="How long it takes to go quiet." options={[[1, '1 min'], [5, '5 min'], [10, '10 min'], [20, '20 min']]} value={s.fade} onPick={setFade} />
      <Choice name="Go dark when left alone" line="The picture stops and the screen goes black. The sound carries on." options={[[30, '30 sec'], [60, '1 min'], [300, '5 min']]} value={s.dark} onPick={(dark) => { saveSettings({ dark }); track('settings_changed', { setting: 'dark', num: dark }); }} />
      <Switch name="Come back after a call" line="It pauses for the call, then returns slowly." on={s.afterCall} onChange={(on) => { saveSettings({ afterCall: on }); track('settings_changed', { setting: 'after_call', on }); }} />
      <Switch name="Play along with other apps" line="When this is off, starting a song or a video pauses the house." on={s.alongside} onChange={setAlongside} />
      <Switch name="Still pictures" line="Follows your phone until you change it here." on={still} onChange={(on) => { saveSettings({ still: on }); track('settings_changed', { setting: 'still', on }); }} />

      <Title>Ads</Title>
      {s.noAds ? <View style={row}><Words name="Ads are off" line="Thank you. This stays with your store account." /></View> : (
        <>
          <Row name="Remove the ads" line="One payment, no subscription." end={price} onPress={() => openSheet('noads')} />
          <Row name="Restore purchases" line="For a new phone, or after installing again." onPress={() => { void restore(); }} />
          {choices ? <Row name="Ad privacy choices" line="The banner is only on the house screen, and it goes when you start a timer." onPress={showAdChoices} /> : null}
        </>
      )}

      <Title>Contact</Title>
      <Row name="Send feedback" onPress={() => mail('Feedback')} />
      <Row name="Report a problem" onPress={() => mail('Problem')} />
      {store ? <Row name="Rate the app" onPress={() => open(store)} /> : null}

      <Title>About</Title>
      <Row name="Where the sounds come from" onPress={() => go('sources')} />
      <Row name="Privacy policy" onPress={() => open(BRAND.privacy)} />
      {TEST_TOOLS ? <Row name="Test crash" line="Only in test builds. Closes the app." onPress={testCrash} /> : null}
      <T style={{ color: C.dim, fontSize: 14, marginTop: 24 }}>{`${BRAND.name} ${BRAND.version}`}</T>
    </Page>
  );
}
