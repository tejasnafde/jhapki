import { AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold } from '@expo-google-fonts/anek-latin';
import { Gotu_400Regular } from '@expo-google-fonts/gotu';
import { useFonts } from 'expo-font';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from './ErrorBoundary';
import { initAds } from './ads';
import { track } from './events';
import { back, go, onFront, screenNow, usePlayer, type SheetName, type View as Place } from './player';
import { loadStore } from './purchases';
import { useFrameLoop } from './scenes/clock';
import { Home } from './screens/Home';
import { Play } from './screens/Play';
import { Saved } from './screens/Saved';
import { Settings } from './screens/Settings';
import { Sources } from './screens/Sources';
import { NoAds } from './sheets/NoAds';
import { NoMail } from './sheets/NoMail';
import { Save } from './sheets/Save';
import { Timer } from './sheets/Timer';
import { Volumes } from './sheets/Volumes';
import { initTelemetry } from './telemetry';
import { C } from './theme';
import { Sheet, Toast } from './ui';

// The house is always there; the other screens open over it.
const OVER: Record<Exclude<Place, 'home'>, React.ComponentType> = { play: Play, saved: Saved, settings: Settings, sources: Sources };
const SHEETS: Record<SheetName, React.ComponentType> = { volumes: Volumes, timer: Timer, save: Save, noads: NoAds, mail: NoMail };

// Before anything draws, so an error on the first screen is recorded too.
initTelemetry();
track('app_open');
track('screen_view', { screen: 'home' });

const goHome = () => go('home');
const fill = StyleSheet.absoluteFill;

export default function App() {
  return <ErrorBoundary screen={screenNow} onHome={goHome}><Main /></ErrorBoundary>;
}

function Main() {
  const [loaded, fontError] = useFonts({ Gotu_400Regular, AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold });
  const view = usePlayer((s) => s.view), sheet = usePlayer((s) => s.sheet), asleep = usePlayer((s) => s.asleep), playing = usePlayer((s) => s.playing);
  const [front, setFront] = useState(AppState.currentState !== 'background');
  useFrameLoop(front);

  useEffect(() => {
    void initAds();
    void loadStore();
    onFront();
    const states = AppState.addEventListener('change', (s) => {
      setFront(s !== 'background');
      if (s === 'active') onFront();
    });
    // A new function each time: React Native ignores one it already has. When Android restarts the screen (a new text size
    // does that), the old screen would then take away the only one.
    const button = BackHandler.addEventListener('hardwareBackPress', () => back());
    return () => { states.remove(); button.remove(); };
  }, []);

  // The phone must not lock while the picture plays. Once the screen has gone black it may.
  const awake = view === 'play' && playing && !asleep;
  useEffect(() => {
    if (!awake) return;
    void activateKeepAwakeAsync('play').catch(() => {});
    return () => { void deactivateKeepAwake('play').catch(() => {}); };
  }, [awake]);
  useEffect(() => { if (Platform.OS === 'android') NavigationBar.setHidden(asleep); }, [asleep]);

  // Without its fonts the app still works, in the phone's own.
  if (!loaded && !fontError) return <View style={{ flex: 1, backgroundColor: C.black }} />;
  const Over = view === 'home' ? null : OVER[view], Inside = sheet ? SHEETS[sheet] : null;
  return (
    <SafeAreaProvider style={{ backgroundColor: C.black }}>
      <StatusBar style="light" hidden={asleep} />
      <ErrorBoundary screen={screenNow} onHome={goHome}><Home /></ErrorBoundary>
      {Over ? <View key={view} pointerEvents="box-none" style={fill}><ErrorBoundary screen={screenNow} onHome={goHome}><Over /></ErrorBoundary></View> : null}
      {Inside ? <View key={sheet} style={fill}><ErrorBoundary screen={screenNow} onHome={goHome}><Sheet><Inside /></Sheet></ErrorBoundary></View> : null}
      <Toast />
    </SafeAreaProvider>
  );
}
